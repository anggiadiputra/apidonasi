import { FastifyRequest, FastifyReply } from "fastify";
import { db } from "../db/index.js";
import { campaigns, campaignUpdates } from "../db/schema.js";
import { eq, and } from "drizzle-orm";
import crypto from "crypto";
import { z } from "zod";

const createCampaignSchema = z.object({
  title: z.string().min(5),
  slug: z.string().min(3),
  target: z.number().positive().optional(),
  minDonation: z.number().positive().optional(),
  maxDonation: z.number().positive().optional(),
  formType: z.number().int().optional(),
  csRotatorConfig: z.record(z.any()).optional(),
  formConfig: z.record(z.any()).optional()
});

const updateCampaignSchema = createCampaignSchema.partial();

export async function createCampaign(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }

  try {
    const validatedData = createCampaignSchema.parse(request.body);
    const { title, slug, target, minDonation, maxDonation, formType, csRotatorConfig, formConfig } = validatedData;
    
    const campaignId = `CMP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const newId = Date.now(); // using Date.now() for bigint pk mockup

    const newCampaign = await request.tenantTx(async (tx) => {
      return await tx.insert(campaigns).values({
        id: newId,
        tenantId: request.tenant!.id,
        campaignId,
        title,
        slug,
        target: target?.toString(),
        minDonation: minDonation ? minDonation.toString() : "10000",
        maxDonation: maxDonation?.toString(),
        formType: formType || 1,
        formConfig: formConfig ? JSON.stringify(formConfig) : "{}",
        csRotatorConfig: csRotatorConfig ? JSON.stringify(csRotatorConfig) : "{}"
      }).returning();
    });

    return reply.status(201).send({
      success: true,
      data: newCampaign[0]
    });
  } catch (err: any) {
    if (err instanceof z.ZodError) {
       return reply.status(400).send({ success: false, error: "Validation error", details: err.errors });
    }
    request.log.error(err);
    reply.status(500).send({ success: false, error: err.message });
  }
}

export async function getCampaigns(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }

  try {
    const list = await request.tenantTx(async (tx) => {
      return await tx.select().from(campaigns).where(eq(campaigns.tenantId, request.tenant!.id));
    });

    return reply.send({
      success: true,
      data: list
    });
  } catch (err: any) {
    request.log.error(err);
    reply.status(500).send({ success: false, error: err.message });
  }
}

export async function getCampaignDetail(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }

  const { slug } = request.params as any;

  try {
    const detail = await request.tenantTx(async (tx) => {
      return await tx
        .select()
        .from(campaigns)
        .where(and(
          eq(campaigns.tenantId, request.tenant!.id),
          eq(campaigns.slug, slug)
        ))
        .limit(1);
    });

    if (detail.length === 0) {
      return reply.status(404).send({ success: false, error: "Campaign not found" });
    }

    return reply.send({
      success: true,
      data: detail[0]
    });
  } catch (err: any) {
    request.log.error(err);
    reply.status(500).send({ success: false, error: err.message });
  }
}

export async function updateCampaign(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }

  const { id } = request.params as any; // Bigint ID or CampaignId

  try {
    const validatedData = updateCampaignSchema.parse(request.body);
    
    // Convert target back to string for numeric DB column if it exists
    const dbUpdateData: any = { ...validatedData, updatedAt: new Date() };
    if (validatedData.target !== undefined) {
      dbUpdateData.target = validatedData.target.toString();
    }
    if (validatedData.minDonation !== undefined) {
      dbUpdateData.minDonation = validatedData.minDonation.toString();
    }
    if (validatedData.maxDonation !== undefined) {
      dbUpdateData.maxDonation = validatedData.maxDonation.toString();
    }
    if (validatedData.csRotatorConfig !== undefined) {
      dbUpdateData.csRotatorConfig = JSON.stringify(validatedData.csRotatorConfig);
    }
    if (validatedData.formConfig !== undefined) {
      dbUpdateData.formConfig = JSON.stringify(validatedData.formConfig);
    }

    const updated = await request.tenantTx(async (tx) => {
      return await tx.update(campaigns)
        .set(dbUpdateData)
        .where(and(
          eq(campaigns.tenantId, request.tenant!.id),
          eq(campaigns.id, BigInt(id))
        ))
        .returning();
    });

    if (updated.length === 0) {
      return reply.status(404).send({ success: false, error: "Campaign not found" });
    }

    return reply.send({
      success: true,
      data: updated[0]
    });
  } catch (err: any) {
    if (err instanceof z.ZodError) {
       return reply.status(400).send({ success: false, error: "Validation error", details: err.errors });
    }
    request.log.error(err);
    reply.status(500).send({ success: false, error: err.message });
  }
}

export async function deleteCampaign(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }

  const { id } = request.params as any;

  try {
    const deleted = await request.tenantTx(async (tx) => {
      return await tx.delete(campaigns)
        .where(and(
          eq(campaigns.tenantId, request.tenant!.id),
          eq(campaigns.id, BigInt(id))
        ))
        .returning();
    });

    if (deleted.length === 0) {
      return reply.status(404).send({ success: false, error: "Campaign not found" });
    }

    return reply.send({
      success: true,
      message: "Campaign deleted successfully"
    });
  } catch (err: any) {
    request.log.error(err);
    reply.status(500).send({ success: false, error: err.message });
  }
}

export async function addCampaignUpdate(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }

  const { id } = request.params as any; // Campaign Bigint ID
  const { title, content } = request.body as any;

  try {
    const newUpdate = await request.tenantTx(async (tx) => {
      // Find campaign by bigint id to get campaignId string
      const campaignList = await tx
        .select()
        .from(campaigns)
        .where(and(
          eq(campaigns.tenantId, request.tenant!.id),
          eq(campaigns.id, BigInt(id))
        ))
        .limit(1);

      if (campaignList.length === 0) {
        throw new Error("Campaign not found");
      }

      const campaign = campaignList[0];

      return await tx.insert(campaignUpdates).values({
        tenantId: request.tenant!.id,
        campaignId: campaign.campaignId,
        title,
        information: content,
        userId: (request.user as any)?.id || null
      }).returning();
    });

    return reply.status(201).send({
      success: true,
      data: newUpdate[0]
    });
  } catch (err: any) {
    request.log.error(err);
    if (err.message === "Campaign not found") {
      return reply.status(404).send({ success: false, error: err.message });
    }
    reply.status(500).send({ success: false, error: err.message });
  }
}
