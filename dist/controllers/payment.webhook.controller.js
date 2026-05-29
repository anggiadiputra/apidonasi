"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.paymentWebhook = paymentWebhook;
const index_js_1 = require("../db/index.js");
const schema_js_1 = require("../db/schema.js");
const drizzle_orm_1 = require("drizzle-orm");
const queue_js_1 = require("../utils/queue.js");
// Generic webhook handler (used by multiple gateways)
async function paymentWebhook(request, reply) {
    const body = request.body;
    // Expecting at least: invoiceId, status
    const { invoiceId, status } = body;
    if (!invoiceId || !status) {
        return reply.status(400).send({ success: false, error: "Missing invoiceId or status" });
    }
    try {
        const result = await (0, index_js_1.withBypassRLSTransaction)(async (tx) => {
            // Find donation bypassing RLS context (since webhooks are global)
            const donationRec = await tx.select().from(schema_js_1.donations).where((0, drizzle_orm_1.eq)(schema_js_1.donations.invoiceId, invoiceId)).limit(1);
            if (donationRec.length === 0) {
                return { found: false };
            }
            const donation = donationRec[0];
            // Update status if not already paid
            if (donation.status !== 1) {
                await tx.update(schema_js_1.donations)
                    .set({ status: 1, updatedAt: new Date() })
                    .where((0, drizzle_orm_1.eq)(schema_js_1.donations.id, donation.id));
                // If escrow, add netAmount to tenant escrowBalance
                if (donation.settlementType === "escrow" && donation.netAmount) {
                    const tenantRec = await tx.select().from(schema_js_1.tenants).where((0, drizzle_orm_1.eq)(schema_js_1.tenants.id, donation.tenantId)).limit(1);
                    if (tenantRec.length > 0) {
                        const current = parseFloat(tenantRec[0].escrowBalance || "0");
                        const added = parseFloat(donation.netAmount);
                        await tx.update(schema_js_1.tenants)
                            .set({ escrowBalance: (current + added).toString() })
                            .where((0, drizzle_orm_1.eq)(schema_js_1.tenants.id, donation.tenantId));
                    }
                }
                // Check if referred by fundraiser to record commission
                if (donation.affUserId) {
                    const affiliateRec = await tx.select()
                        .from(schema_js_1.affiliates)
                        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.affiliates.tenantId, donation.tenantId), (0, drizzle_orm_1.eq)(schema_js_1.affiliates.userId, donation.affUserId), (0, drizzle_orm_1.eq)(schema_js_1.affiliates.campaignId, donation.campaignId), (0, drizzle_orm_1.eq)(schema_js_1.affiliates.isActive, true)))
                        .limit(1);
                    if (affiliateRec.length > 0) {
                        const affiliate = affiliateRec[0];
                        const rules = affiliate.commissionRules;
                        let commissionAmount = 0;
                        const mainDonateNum = parseFloat(donation.mainDonate || donation.nominal);
                        if (rules && rules.type === "fixed") {
                            commissionAmount = parseFloat(rules.value || "0");
                        }
                        else if (rules && rules.type === "percent") {
                            const pct = parseFloat(rules.value || "0");
                            commissionAmount = mainDonateNum * (pct / 100);
                        }
                        if (commissionAmount > 0) {
                            await tx.insert(schema_js_1.affiliateSubmits).values({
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
        const donation = result.donation;
        // Enqueue notifications (simplified)
        if (donation.email) {
            await queue_js_1.notificationQueue.add('email', {
                to: donation.email,
                subject: "Payment Received",
                html: `<p>Thank you, ${donation.name}. Your payment for invoice ${donation.invoiceId} is received.</p>`
            });
        }
        if (donation.whatsapp) {
            await queue_js_1.notificationQueue.add('whatsapp', { whatsapp: donation.whatsapp, message: `Payment received for ${donation.invoiceId}` });
        }
        return reply.send({ success: true, message: "Webhook processed" });
    }
    catch (err) {
        request.log.error(err);
        return reply.status(500).send({ success: false, error: err.message });
    }
}
