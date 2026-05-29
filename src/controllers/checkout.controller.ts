import { FastifyRequest, FastifyReply } from "fastify";
import { db } from "../db/index.js";
import { tenants, donations, campaigns, affiliates } from "../db/schema.js";
import { eq, and } from "drizzle-orm";
import { z } from "zod";
import crypto from "crypto";
import { rotateCS } from "../utils/cs-rotator.js";

const checkoutSchema = z.object({
  campaignSlug: z.string(),
  name: z.string().min(2),
  email: z.string().email().optional().or(z.literal('')),
  whatsapp: z.string().min(9),
  nominal: z.number().positive(),
  paymentGateway: z.string(), // e.g., 'midtrans', 'tripay', 'moota', 'ipaymu', 'flip', 'remitcepat'
  paymentMethod: z.string(),
  settlementType: z.enum(["direct", "escrow"]).default("escrow"),
  referralCode: z.string().optional(),
  utm_source: z.string().optional(),
  utm_medium: z.string().optional(),
  utm_campaign: z.string().optional()
});

export async function processCheckout(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }

  try {
    const validatedData = checkoutSchema.parse(request.body);
    const { campaignSlug, name, email, whatsapp, nominal, paymentGateway, paymentMethod, settlementType, referralCode, utm_source, utm_medium, utm_campaign } = validatedData;

    // Get Campaign Details
    const campaignList = await request.tenantTx(async (tx) => {
      return await tx.select().from(campaigns).where(
        and(eq(campaigns.tenantId, request.tenant!.id), eq(campaigns.slug, campaignSlug))
      ).limit(1);
    });

    if (campaignList.length === 0) {
      return reply.status(404).send({ success: false, error: "Campaign not found" });
    }

    const campaign = campaignList[0];

    // Validate Min/Max Nominal
    const minDonation = parseFloat(campaign.minDonation || "10000");
    if (nominal < minDonation) {
      return reply.status(400).send({ success: false, error: `Minimum donation is Rp ${minDonation}` });
    }
    if (campaign.maxDonation) {
      const maxDonation = parseFloat(campaign.maxDonation);
      if (nominal > maxDonation) {
         return reply.status(400).send({ success: false, error: `Maximum donation is Rp ${maxDonation}` });
      }
    }

    // Assign CS Rotator
    let csId: string | null = null;
    if (campaign.csRotatorConfig && campaign.csRotatorConfig !== "{}") {
      try {
        const config = JSON.parse(campaign.csRotatorConfig);
        if (Array.isArray(config) && config.length > 0) {
          // Get today's donations for this campaign grouped by CS
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          
          const donationsList = await request.tenantTx(async (tx) => {
            return await tx.select({ csId: donations.csId }).from(donations).where(
              and(
                eq(donations.tenantId, request.tenant!.id),
                eq(donations.campaignId, campaign.campaignId) // Using campaignId text
                // Ideally also check createdAt >= today
              )
            );
          });
          
          const donationsToday: Record<string, number> = {};
          for (const d of donationsList) {
             if (d.csId) {
                donationsToday[d.csId] = (donationsToday[d.csId] || 0) + 1;
             }
          }
          
          csId = rotateCS(config, donationsToday);
        }
      } catch (e) {
        request.log.error({ err: e }, "CS Rotator error");
      }
    }

    // Check if referralCode is provided to attribute to a fundraiser
    let affUserId: string | null = null;
    if (referralCode) {
      const affiliateList = await request.tenantTx(async (tx) => {
        return await tx.select()
          .from(affiliates)
          .where(and(
            eq(affiliates.tenantId, request.tenant!.id),
            eq(affiliates.affCode, referralCode),
            eq(affiliates.campaignId, campaign.campaignId),
            eq(affiliates.isActive, true)
          ))
          .limit(1);
      });
      if (affiliateList.length > 0) {
        affUserId = affiliateList[0].userId;
      }
    }

    // Unique Code for Manual Bank Transfer (e.g., Moota)
    let uniqueCode = 0;
    if (paymentGateway === "moota" || paymentGateway === "manual") {
       uniqueCode = Math.floor(Math.random() * 900) + 100; // 100 to 999
    }

    // Fee calculation (example logic: 5% platform fee if escrow)
    let feePlatform = 0;
    let feeGateway = 4000; // flat mockup gateway fee
    if (settlementType === "escrow") {
       feePlatform = nominal * 0.05; 
    }
    
    const netAmount = nominal + uniqueCode - feePlatform - feeGateway;

    // Create Invoice ID
    const invoiceId = `INV-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const newId = Date.now();

    const newDonation = await request.tenantTx(async (tx) => {
      const donation = await tx.insert(donations).values({
        id: newId,
        tenantId: request.tenant!.id,
        campaignId: campaign.campaignId,
        invoiceId,
        userId: (request.user as any)?.id || null, // if logged in
        name,
        email,
        whatsapp,
        nominal: nominal.toString(),
        mainDonate: nominal.toString(),
        uniqueCode,
        paymentGateway,
        paymentMethod,
        settlementType,
        feePlatform: feePlatform.toString(),
        feeGateway: feeGateway.toString(),
        netAmount: netAmount.toString(),
        status: 0, // Pending
        csId,
        affUserId,
        utmData: {
          utm_source: utm_source || null,
          utm_medium: utm_medium || null,
          utm_campaign: utm_campaign || null
        }
      }).returning();
      // If escrow, add netAmount to tenant escrowBalance
      if (settlementType === "escrow") {
        const tenantRec = await tx.select().from(tenants).where(eq(tenants.id, request.tenant!.id)).limit(1);
        if (tenantRec.length > 0) {
          const current = parseFloat(tenantRec[0].escrowBalance as any);
          const added = parseFloat(netAmount.toString());
          await tx.update(tenants)
            .set({ escrowBalance: (current + added).toString() })
            .where(eq(tenants.id, request.tenant!.id));
        }
      }
      return donation;
    });

    // In a real scenario, here we would call Midtrans/Tripay/Moota API to get payment URL/VA number
    // For MVP, we just return the invoice and mockup payment link.
    const paymentUrl = `https://payment.${request.tenant.slug}.saasdonasi.id/pay/${invoiceId}`;

    return reply.status(201).send({
      success: true,
      message: "Checkout successful",
      data: {
        invoiceId,
        nominal: newDonation[0].nominal,
        uniqueCode: newDonation[0].uniqueCode,
        totalPayment: nominal + uniqueCode,
        paymentUrl,
        paymentGateway,
        paymentMethod,
        settlementType,
        assignedCs: csId
      }
    });

  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return reply.status(400).send({ success: false, error: "Validation error", details: err.errors });
    }
    request.log.error(err);
    reply.status(500).send({ success: false, error: err.message });
  }
}
