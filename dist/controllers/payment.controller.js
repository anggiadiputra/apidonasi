"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.mootaWebhook = exports.paymentWebhook = void 0;
exports.savePaymentConfig = savePaymentConfig;
exports.getPaymentConfig = getPaymentConfig;
const schema_js_1 = require("../db/schema.js");
const drizzle_orm_1 = require("drizzle-orm");
// Save payment provider configuration for a tenant (e.g., Midtrans API keys)
async function savePaymentConfig(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    const body = request.body;
    const { provider, config } = body; // config is arbitrary JSON
    if (!provider || !config) {
        return reply.status(400).send({ success: false, error: "Missing provider or config" });
    }
    const key = `payment_${provider}`;
    await request.tenantTx(async (tx) => {
        // Upsert into tenantSettings under tenant RLS transaction
        const existing = await tx.select().from(schema_js_1.tenantSettings).where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.tenantSettings.tenantId, request.tenant.id), (0, drizzle_orm_1.eq)(schema_js_1.tenantSettings.key, key))).limit(1);
        if (existing.length > 0) {
            await tx.update(schema_js_1.tenantSettings)
                .set({ valueJson: config })
                .where((0, drizzle_orm_1.eq)(schema_js_1.tenantSettings.id, existing[0].id));
        }
        else {
            await tx.insert(schema_js_1.tenantSettings).values({
                tenantId: request.tenant.id,
                key,
                valueJson: config
            });
        }
    });
    return reply.send({ success: true, message: `Config saved for ${provider}` });
}
// Retrieve payment provider configuration for a tenant
async function getPaymentConfig(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    const { provider } = request.params;
    const key = `payment_${provider}`;
    const rec = await request.tenantTx(async (tx) => {
        return await tx.select().from(schema_js_1.tenantSettings).where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.tenantSettings.tenantId, request.tenant.id), (0, drizzle_orm_1.eq)(schema_js_1.tenantSettings.key, key))).limit(1);
    });
    if (rec.length === 0) {
        return reply.status(404).send({ success: false, error: "Config not found" });
    }
    const config = rec[0].valueJson;
    return reply.send({ success: true, data: config });
}
// Forward webhook handling to generic webhook controller
const payment_webhook_controller_js_1 = require("./payment.webhook.controller.js");
exports.paymentWebhook = payment_webhook_controller_js_1.paymentWebhook;
// Alias for Moota-specific webhook (same handling for demo)
exports.mootaWebhook = payment_webhook_controller_js_1.paymentWebhook;
