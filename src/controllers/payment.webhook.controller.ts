import { FastifyRequest, FastifyReply } from "fastify";
import { db, withBypassRLSTransaction } from "../db/index.js";
import { donations, tenants, affiliates, affiliateSubmits } from "../db/schema.js";
import { eq, and } from "drizzle-orm";
import { notificationQueue } from "../utils/queue.js";

// Generic webhook handler (used by multiple gateways)
export async function paymentWebhook(request: FastifyRequest, reply: FastifyReply) {
  const body = request.body as any;
  // Expecting at least: invoiceId, status
  const { invoiceId, status } = body;
  if (!invoiceId || !status) {
    return reply.status(400).send({ success: false, error: "Missing invoiceId or status" });
  }

  try {
    const result = await withBypassRLSTransaction(async (tx) => {
      // Find donation bypassing RLS context (since webhooks are global)
      const donationRec = await tx.select().from(donations).where(eq(donations.invoiceId, invoiceId)).limit(1);
      if (donationRec.length === 0) {
        return { found: false };
      }
      
      const donation = donationRec[0];
      // Update status if not already paid
      if (donation.status !== 1) {
        await tx.update(donations)
          .set({ status: 1, updatedAt: new Date() })
          .where(eq(donations.id, donation.id));

        // If escrow, add netAmount to tenant escrowBalance
        if (donation.settlementType === "escrow" && donation.netAmount) {
          const tenantRec = await tx.select().from(tenants).where(eq(tenants.id, donation.tenantId)).limit(1);
          if (tenantRec.length > 0) {
            const current = parseFloat(tenantRec[0].escrowBalance as string || "0");
            const added = parseFloat(donation.netAmount as string);
            await tx.update(tenants)
              .set({ escrowBalance: (current + added).toString() })
              .where(eq(tenants.id, donation.tenantId));
          }
        }

        // Check if referred by fundraiser to record commission
        if (donation.affUserId) {
          const affiliateRec = await tx.select()
            .from(affiliates)
            .where(and(
              eq(affiliates.tenantId, donation.tenantId),
              eq(affiliates.userId, donation.affUserId),
              eq(affiliates.campaignId, donation.campaignId),
              eq(affiliates.isActive, true)
            ))
            .limit(1);

          if (affiliateRec.length > 0) {
            const affiliate = affiliateRec[0];
            const rules = affiliate.commissionRules as any;
            let commissionAmount = 0;
            const mainDonateNum = parseFloat(donation.mainDonate || donation.nominal);

            if (rules && rules.type === "fixed") {
              commissionAmount = parseFloat(rules.value || "0");
            } else if (rules && rules.type === "percent") {
              const pct = parseFloat(rules.value || "0");
              commissionAmount = mainDonateNum * (pct / 100);
            }

            if (commissionAmount > 0) {
              await tx.insert(affiliateSubmits).values({
                tenantId: donation.tenantId,
                donationId: donation.id,
                campaignId: donation.campaignId,
                affcodeId: affiliate.id,
                payoutStatus: "pending",
                nominalCommission: commissionAmount.toString()
              });
            }
          }
        }
      }
      return { found: true, donation };
    });

    if (!result.found) {
      return reply.status(404).send({ success: false, error: "Donation not found" });
    }

    const donation = result.donation!;

    // Enqueue notifications (simplified)
    if (donation.email) {
      await notificationQueue.add('email', {
        to: donation.email,
        subject: "Payment Received",
        html: `<p>Thank you, ${donation.name}. Your payment for invoice ${donation.invoiceId} is received.</p>`
      });
    }
    if (donation.whatsapp) {
      await notificationQueue.add('whatsapp', { whatsapp: donation.whatsapp, message: `Payment received for ${donation.invoiceId}` });
    }

    return reply.send({ success: true, message: "Webhook processed" });
  } catch (err: any) {
    request.log.error(err);
    return reply.status(500).send({ success: false, error: err.message });
  }
}

