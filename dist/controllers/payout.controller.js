"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requestPayout = requestPayout;
exports.getPayouts = getPayouts;
exports.approvePayout = approvePayout;
const index_js_1 = require("../db/index.js");
const schema_js_1 = require("../db/schema.js");
const drizzle_orm_1 = require("drizzle-orm");
const zod_1 = require("zod");
const requestPayoutSchema = zod_1.z.object({
    amount: zod_1.z.number().positive(),
    bankName: zod_1.z.string().min(2),
    bankAccount: zod_1.z.string().min(5),
    accountName: zod_1.z.string().min(2)
});
async function requestPayout(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    try {
        const validatedData = requestPayoutSchema.parse(request.body);
        const newPayout = await request.tenantTx(async (tx) => {
            return await tx.insert(schema_js_1.payoutRequests).values({
                tenantId: request.tenant.id,
                amount: validatedData.amount.toString(),
                bankName: validatedData.bankName,
                bankAccount: validatedData.bankAccount,
                accountName: validatedData.accountName,
                status: "pending"
            }).returning();
        });
        return reply.status(201).send({
            success: true,
            message: "Payout request submitted successfully",
            data: newPayout[0]
        });
    }
    catch (err) {
        if (err instanceof zod_1.z.ZodError) {
            return reply.status(400).send({ success: false, error: "Validation error", details: err.errors });
        }
        request.log.error(err);
        reply.status(500).send({ success: false, error: err.message });
    }
}
async function getPayouts(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    try {
        const payouts = await request.tenantTx(async (tx) => {
            return await tx.select().from(schema_js_1.payoutRequests).where((0, drizzle_orm_1.eq)(schema_js_1.payoutRequests.tenantId, request.tenant.id));
        });
        return reply.send({
            success: true,
            data: payouts
        });
    }
    catch (err) {
        request.log.error(err);
        reply.status(500).send({ success: false, error: err.message });
    }
}
// Super admin endpoint to approve payout (bypassing tenant RLS scope)
async function approvePayout(request, reply) {
    const { id } = request.params;
    const { status } = request.body; // approved, rejected, completed
    try {
        const updated = await (0, index_js_1.withBypassRLSTransaction)(async (tx) => {
            // Update payout request status first
            const payoutList = await tx.update(schema_js_1.payoutRequests)
                .set({
                status,
                processedBy: request.user?.id,
                updatedAt: new Date()
            })
                .where((0, drizzle_orm_1.eq)(schema_js_1.payoutRequests.id, id))
                .returning();
            if (payoutList.length === 0) {
                return payoutList;
            }
            const payout = payoutList[0];
            // If approved, deduct amount from tenant escrow balance
            if (status === "approved") {
                // Fetch tenant current escrow balance
                const tenantRecord = await tx.select().from(schema_js_1.tenants).where((0, drizzle_orm_1.eq)(schema_js_1.tenants.id, payout.tenantId)).limit(1);
                if (tenantRecord.length > 0) {
                    const currentBalance = parseFloat(tenantRecord[0].escrowBalance || "0");
                    const newBalance = Math.max(0, currentBalance - parseFloat(payout.amount));
                    await tx.update(schema_js_1.tenants)
                        .set({ escrowBalance: newBalance.toString() })
                        .where((0, drizzle_orm_1.eq)(schema_js_1.tenants.id, payout.tenantId));
                }
            }
            return payoutList;
        });
        if (updated.length === 0) {
            return reply.status(404).send({ success: false, error: "Payout request not found" });
        }
        return reply.send({
            success: true,
            message: `Payout marked as ${status}`,
            data: updated[0]
        });
    }
    catch (err) {
        request.log.error(err);
        reply.status(500).send({ success: false, error: err.message });
    }
}
