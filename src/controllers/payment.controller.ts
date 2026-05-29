import { FastifyRequest, FastifyReply } from "fastify";
import { db } from "../db/index.js";
import { tenantSettings, tenants } from "../db/schema.js";
import { eq, and } from "drizzle-orm";
import { notificationQueue } from "../utils/queue.js";

// Save payment provider configuration for a tenant (e.g., Midtrans API keys)
export async function savePaymentConfig(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }
  const body = request.body as any;
  const { provider, config } = body; // config is arbitrary JSON
  if (!provider || !config) {
    return reply.status(400).send({ success: false, error: "Missing provider or config" });
  }
  const key = `payment_${provider}`;

  await request.tenantTx(async (tx) => {
    // Upsert into tenantSettings under tenant RLS transaction
    const existing = await tx.select().from(tenantSettings).where(
      and(
        eq(tenantSettings.tenantId, request.tenant!.id),
        eq(tenantSettings.key, key)
      )
    ).limit(1);

    if (existing.length > 0) {
      await tx.update(tenantSettings)
        .set({ valueJson: config })
        .where(eq(tenantSettings.id, existing[0].id));
    } else {
      await tx.insert(tenantSettings).values({
        tenantId: request.tenant!.id,
        key,
        valueJson: config
      });
    }
  });

  return reply.send({ success: true, message: `Config saved for ${provider}` });
}

// Retrieve payment provider configuration for a tenant
export async function getPaymentConfig(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }
  const { provider } = request.params as any;
  const key = `payment_${provider}`;

  const rec = await request.tenantTx(async (tx) => {
    return await tx.select().from(tenantSettings).where(
      and(
        eq(tenantSettings.tenantId, request.tenant!.id),
        eq(tenantSettings.key, key)
      )
    ).limit(1);
  });

  if (rec.length === 0) {
    return reply.status(404).send({ success: false, error: "Config not found" });
  }
  
  const config = rec[0].valueJson;
  return reply.send({ success: true, data: config });
}

// Forward webhook handling to generic webhook controller
import { paymentWebhook as genericWebhook } from "./payment.webhook.controller.js";
export const paymentWebhook = genericWebhook;

// Alias for Moota-specific webhook (same handling for demo)
export const mootaWebhook = genericWebhook;

