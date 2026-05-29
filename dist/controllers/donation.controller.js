"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getDonations = getDonations;
exports.getDonationByInvoice = getDonationByInvoice;
exports.updateDonationStatus = updateDonationStatus;
exports.cancelDonation = cancelDonation;
exports.getDonationSummary = getDonationSummary;
const schema_js_1 = require("../db/schema.js");
const drizzle_orm_1 = require("drizzle-orm");
// ----------------------------------------------------------------
// GET /api/v1/donations
// List all donations for the authenticated tenant (paginated, filterable)
// ----------------------------------------------------------------
async function getDonations(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    const query = request.query;
    const page = Math.max(1, parseInt(query.page || "1"));
    const limit = Math.min(100, Math.max(1, parseInt(query.limit || "20")));
    const offset = (page - 1) * limit;
    const status = query.status !== undefined ? parseInt(query.status) : undefined;
    const campaignId = query.campaign_id;
    const search = query.search;
    try {
        const results = await request.tenantTx(async (tx) => {
            let q = tx
                .select({
                id: schema_js_1.donations.id,
                invoiceId: schema_js_1.donations.invoiceId,
                campaignId: schema_js_1.donations.campaignId,
                name: schema_js_1.donations.name,
                email: schema_js_1.donations.email,
                whatsapp: schema_js_1.donations.whatsapp,
                nominal: schema_js_1.donations.nominal,
                uniqueCode: schema_js_1.donations.uniqueCode,
                paymentGateway: schema_js_1.donations.paymentGateway,
                paymentMethod: schema_js_1.donations.paymentMethod,
                settlementType: schema_js_1.donations.settlementType,
                feePlatform: schema_js_1.donations.feePlatform,
                feeGateway: schema_js_1.donations.feeGateway,
                netAmount: schema_js_1.donations.netAmount,
                status: schema_js_1.donations.status,
                csId: schema_js_1.donations.csId,
                affUserId: schema_js_1.donations.affUserId,
                utmData: schema_js_1.donations.utmData,
                createdAt: schema_js_1.donations.createdAt,
                updatedAt: schema_js_1.donations.updatedAt,
            })
                .from(schema_js_1.donations)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.donations.tenantId, request.tenant.id), status !== undefined ? (0, drizzle_orm_1.eq)(schema_js_1.donations.status, status) : undefined, campaignId ? (0, drizzle_orm_1.eq)(schema_js_1.donations.campaignId, campaignId) : undefined, search ? (0, drizzle_orm_1.like)(schema_js_1.donations.name, `%${search}%`) : undefined))
                .orderBy((0, drizzle_orm_1.desc)(schema_js_1.donations.createdAt))
                .limit(limit)
                .offset(offset);
            return await q;
        });
        const totalResult = await request.tenantTx(async (tx) => {
            return await tx
                .select({ count: (0, drizzle_orm_1.sql) `count(*)::int` })
                .from(schema_js_1.donations)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.donations.tenantId, request.tenant.id), status !== undefined ? (0, drizzle_orm_1.eq)(schema_js_1.donations.status, status) : undefined, campaignId ? (0, drizzle_orm_1.eq)(schema_js_1.donations.campaignId, campaignId) : undefined, search ? (0, drizzle_orm_1.like)(schema_js_1.donations.name, `%${search}%`) : undefined));
        });
        const total = totalResult[0]?.count || 0;
        return reply.send({
            success: true,
            data: results,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        });
    }
    catch (err) {
        request.log.error(err);
        return reply.status(500).send({ success: false, error: err.message });
    }
}
// ----------------------------------------------------------------
// GET /api/v1/donations/:invoiceId
// Get a single donation by invoice ID (accessible by tenant staff and public donator)
// ----------------------------------------------------------------
async function getDonationByInvoice(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    const { invoiceId } = request.params;
    try {
        const result = await request.tenantTx(async (tx) => {
            return await tx
                .select()
                .from(schema_js_1.donations)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.donations.tenantId, request.tenant.id), (0, drizzle_orm_1.eq)(schema_js_1.donations.invoiceId, invoiceId)))
                .limit(1);
        });
        if (result.length === 0) {
            return reply.status(404).send({ success: false, error: "Donation not found" });
        }
        return reply.send({ success: true, data: result[0] });
    }
    catch (err) {
        request.log.error(err);
        return reply.status(500).send({ success: false, error: err.message });
    }
}
// ----------------------------------------------------------------
// PATCH /api/v1/donations/:invoiceId/status
// Update donation payment status (e.g., confirm manual bank transfer)
// Status: 0=pending, 1=paid/confirmed, 2=failed/cancelled
// ----------------------------------------------------------------
async function updateDonationStatus(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    const { invoiceId } = request.params;
    const body = request.body;
    const { status, note } = body;
    if (![0, 1, 2].includes(status)) {
        return reply.status(400).send({
            success: false,
            error: "Invalid status. Use 0 (pending), 1 (confirmed/paid), 2 (failed/cancelled)",
        });
    }
    try {
        // Check donation exists under this tenant
        const existing = await request.tenantTx(async (tx) => {
            return await tx
                .select()
                .from(schema_js_1.donations)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.donations.tenantId, request.tenant.id), (0, drizzle_orm_1.eq)(schema_js_1.donations.invoiceId, invoiceId)))
                .limit(1);
        });
        if (existing.length === 0) {
            return reply.status(404).send({ success: false, error: "Donation not found" });
        }
        // Update status
        const updated = await request.tenantTx(async (tx) => {
            return await tx
                .update(schema_js_1.donations)
                .set({
                status,
                updatedAt: new Date(),
            })
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.donations.tenantId, request.tenant.id), (0, drizzle_orm_1.eq)(schema_js_1.donations.invoiceId, invoiceId)))
                .returning();
        });
        const statusLabels = { 0: "pending", 1: "confirmed", 2: "failed" };
        return reply.send({
            success: true,
            message: `Donation status updated to "${statusLabels[status]}"`,
            data: updated[0],
        });
    }
    catch (err) {
        request.log.error(err);
        return reply.status(500).send({ success: false, error: err.message });
    }
}
// ----------------------------------------------------------------
// DELETE /api/v1/donations/:invoiceId
// Soft-cancel a donation (set status to 2/failed). Owner only.
// ----------------------------------------------------------------
async function cancelDonation(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    const { invoiceId } = request.params;
    try {
        const existing = await request.tenantTx(async (tx) => {
            return await tx
                .select()
                .from(schema_js_1.donations)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.donations.tenantId, request.tenant.id), (0, drizzle_orm_1.eq)(schema_js_1.donations.invoiceId, invoiceId)))
                .limit(1);
        });
        if (existing.length === 0) {
            return reply.status(404).send({ success: false, error: "Donation not found" });
        }
        if (existing[0].status === 1) {
            return reply.status(400).send({
                success: false,
                error: "Cannot cancel a donation that has already been confirmed/paid",
            });
        }
        await request.tenantTx(async (tx) => {
            return await tx
                .update(schema_js_1.donations)
                .set({ status: 2, updatedAt: new Date() })
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.donations.tenantId, request.tenant.id), (0, drizzle_orm_1.eq)(schema_js_1.donations.invoiceId, invoiceId)));
        });
        return reply.send({ success: true, message: "Donation cancelled successfully" });
    }
    catch (err) {
        request.log.error(err);
        return reply.status(500).send({ success: false, error: err.message });
    }
}
// ----------------------------------------------------------------
// GET /api/v1/donations/summary
// Get total donation stats for the tenant dashboard
// ----------------------------------------------------------------
async function getDonationSummary(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    try {
        const stats = await request.tenantTx(async (tx) => {
            return await tx
                .select({
                totalTransactions: (0, drizzle_orm_1.sql) `count(*)::int`,
                totalNominal: (0, drizzle_orm_1.sql) `coalesce(sum(${schema_js_1.donations.nominal}::numeric), 0)::text`,
                totalPending: (0, drizzle_orm_1.sql) `count(*) filter (where ${schema_js_1.donations.status} = 0)::int`,
                totalConfirmed: (0, drizzle_orm_1.sql) `count(*) filter (where ${schema_js_1.donations.status} = 1)::int`,
                totalFailed: (0, drizzle_orm_1.sql) `count(*) filter (where ${schema_js_1.donations.status} = 2)::int`,
                totalNetAmount: (0, drizzle_orm_1.sql) `coalesce(sum(${schema_js_1.donations.netAmount}::numeric) filter (where ${schema_js_1.donations.status} = 1), 0)::text`,
            })
                .from(schema_js_1.donations)
                .where((0, drizzle_orm_1.eq)(schema_js_1.donations.tenantId, request.tenant.id));
        });
        return reply.send({ success: true, data: stats[0] });
    }
    catch (err) {
        request.log.error(err);
        return reply.status(500).send({ success: false, error: err.message });
    }
}
