"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerAffiliate = registerAffiliate;
exports.trackClick = trackClick;
exports.requestPayout = requestPayout;
exports.getPayouts = getPayouts;
exports.getStats = getStats;
exports.getSubmits = getSubmits;
exports.reviewPayout = reviewPayout;
const index_js_1 = require("../db/index.js");
const schema_js_1 = require("../db/schema.js");
const drizzle_orm_1 = require("drizzle-orm");
const zod_1 = require("zod");
// Zod schema for affiliate registration
const registerAffiliateSchema = zod_1.z.object({
    campaignId: zod_1.z.string().min(1),
    affCode: zod_1.z.string().min(3),
    commissionRules: zod_1.z.object({
        type: zod_1.z.enum(["fixed", "percent"]),
        value: zod_1.z.number().or(zod_1.z.string())
    }).default({ type: "percent", value: 5 })
});
async function registerAffiliate(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    const userId = request.user?.id;
    if (!userId) {
        return reply.status(401).send({ success: false, error: "Unauthorized" });
    }
    try {
        const body = registerAffiliateSchema.parse(request.body);
        const { campaignId, affCode, commissionRules } = body;
        // Check if campaign exists under tenant context
        const campaignList = await request.tenantTx(async (tx) => {
            return await tx.select()
                .from(schema_js_1.campaigns)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.campaigns.tenantId, request.tenant.id), (0, drizzle_orm_1.eq)(schema_js_1.campaigns.campaignId, campaignId)))
                .limit(1);
        });
        if (campaignList.length === 0) {
            return reply.status(404).send({ success: false, error: "Campaign not found" });
        }
        // Check if affCode is already taken globally
        const existingAff = await (0, index_js_1.withBypassRLSTransaction)(async (tx) => {
            return await tx.select().from(schema_js_1.affiliates).where((0, drizzle_orm_1.eq)(schema_js_1.affiliates.affCode, affCode)).limit(1);
        });
        if (existingAff.length > 0) {
            return reply.status(400).send({ success: false, error: "Affiliate referral code already exists" });
        }
        // Insert new affiliate record
        const newAff = await request.tenantTx(async (tx) => {
            return await tx.insert(schema_js_1.affiliates).values({
                tenantId: request.tenant.id,
                campaignId,
                userId,
                affCode,
                commissionRules,
                isActive: true
            }).returning();
        });
        return reply.status(201).send({
            success: true,
            message: "Affiliate registered successfully",
            data: newAff[0]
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
// Zod schema for click tracking
const trackClickSchema = zod_1.z.object({
    affCode: zod_1.z.string().min(1),
    campaignId: zod_1.z.string().optional()
});
async function trackClick(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    try {
        const body = trackClickSchema.parse(request.body);
        const { affCode, campaignId } = body;
        // Look up affiliate code under tenant scope
        const affList = await request.tenantTx(async (tx) => {
            return await tx.select()
                .from(schema_js_1.affiliates)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.affiliates.tenantId, request.tenant.id), (0, drizzle_orm_1.eq)(schema_js_1.affiliates.affCode, affCode)))
                .limit(1);
        });
        if (affList.length === 0) {
            return reply.status(404).send({ success: false, error: "Affiliate code not found" });
        }
        const affiliate = affList[0];
        // Detect IP, Browser, OS from user agent and headers
        const ip = request.ip || "";
        const userAgent = request.headers["user-agent"] || "";
        let os = "Unknown OS";
        if (userAgent.includes("Windows"))
            os = "Windows";
        else if (userAgent.includes("Macintosh") || userAgent.includes("Mac OS"))
            os = "macOS";
        else if (userAgent.includes("Linux"))
            os = "Linux";
        else if (userAgent.includes("Android"))
            os = "Android";
        else if (userAgent.includes("like Mac"))
            os = "iOS";
        let browser = "Unknown Browser";
        if (userAgent.includes("Firefox"))
            browser = "Firefox";
        else if (userAgent.includes("Chrome"))
            browser = "Chrome";
        else if (userAgent.includes("Safari") && !userAgent.includes("Chrome"))
            browser = "Safari";
        else if (userAgent.includes("Edge"))
            browser = "Edge";
        // Insert click record
        const clickRecord = await request.tenantTx(async (tx) => {
            return await tx.insert(schema_js_1.affiliateClicks).values({
                tenantId: request.tenant.id,
                campaignId: campaignId || affiliate.campaignId,
                affcodeId: affiliate.id,
                ip,
                os,
                browser
            }).returning();
        });
        return reply.status(201).send({
            success: true,
            message: "Click tracked successfully",
            data: clickRecord[0]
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
// Zod schema for payout requests
const requestPayoutSchema = zod_1.z.object({
    bankName: zod_1.z.string().min(2),
    bankNo: zod_1.z.string().min(5),
    bankAn: zod_1.z.string().min(2),
    affSubmitIds: zod_1.z.array(zod_1.z.number().or(zod_1.z.string())).min(1)
});
async function requestPayout(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    const userId = request.user?.id;
    if (!userId) {
        return reply.status(401).send({ success: false, error: "Unauthorized" });
    }
    try {
        const body = requestPayoutSchema.parse(request.body);
        const { bankName, bankNo, bankAn, affSubmitIds } = body;
        const idsAsBigInt = affSubmitIds.map(id => BigInt(id));
        const result = await request.tenantTx(async (tx) => {
            // 1. Fetch submits that are pending and belong to affiliates created by this fundraiser
            const submitsList = await tx.select({
                id: schema_js_1.affiliateSubmits.id,
                nominalCommission: schema_js_1.affiliateSubmits.nominalCommission,
                payoutStatus: schema_js_1.affiliateSubmits.payoutStatus,
                affuserId: schema_js_1.affiliates.userId
            })
                .from(schema_js_1.affiliateSubmits)
                .innerJoin(schema_js_1.affiliates, (0, drizzle_orm_1.eq)(schema_js_1.affiliateSubmits.affcodeId, schema_js_1.affiliates.id))
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.affiliateSubmits.tenantId, request.tenant.id), (0, drizzle_orm_1.eq)(schema_js_1.affiliateSubmits.payoutStatus, "pending"), (0, drizzle_orm_1.eq)(schema_js_1.affiliates.userId, userId), (0, drizzle_orm_1.inArray)(schema_js_1.affiliateSubmits.id, idsAsBigInt)));
            if (submitsList.length < idsAsBigInt.length) {
                throw new Error("Some selected commissions are invalid, not pending, or do not belong to you");
            }
            // 2. Prevent double requesting
            const activePayouts = await tx.select({
                affSubmitIds: schema_js_1.affiliatePayouts.affSubmitIds
            })
                .from(schema_js_1.affiliatePayouts)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.affiliatePayouts.tenantId, request.tenant.id), (0, drizzle_orm_1.eq)(schema_js_1.affiliatePayouts.userId, userId), (0, drizzle_orm_1.inArray)(schema_js_1.affiliatePayouts.status, ["pending", "approved"])));
            const alreadyRequestedIds = new Set();
            activePayouts.forEach((p) => {
                const ids = p.affSubmitIds;
                if (Array.isArray(ids)) {
                    ids.forEach((id) => alreadyRequestedIds.add(id.toString()));
                }
            });
            for (const id of idsAsBigInt) {
                if (alreadyRequestedIds.has(id.toString())) {
                    throw new Error(`Commission ID ${id.toString()} has already been requested for payout`);
                }
            }
            // Calculate total nominal payout
            let totalPayout = 0;
            submitsList.forEach((sub) => {
                totalPayout += parseFloat(sub.nominalCommission || "0");
            });
            if (totalPayout <= 0) {
                throw new Error("Total payout commission must be greater than 0");
            }
            const payoutNumber = "PA-" + Math.random().toString(36).substring(2, 10).toUpperCase();
            // Insert payout request
            const newPayoutList = await tx.insert(schema_js_1.affiliatePayouts).values({
                tenantId: request.tenant.id,
                userId,
                payoutNumber,
                affSubmitIds: affSubmitIds.map(id => id.toString()),
                nominalPayout: totalPayout.toString(),
                status: "pending",
                bankName,
                bankNo,
                bankAn
            }).returning();
            return newPayoutList[0];
        });
        return reply.status(201).send({
            success: true,
            message: "Affiliate payout request submitted successfully",
            data: result
        });
    }
    catch (err) {
        if (err instanceof zod_1.z.ZodError) {
            return reply.status(400).send({ success: false, error: "Validation error", details: err.errors });
        }
        request.log.error(err);
        reply.status(err.message.includes("Commission ID") || err.message.includes("Some selected commissions") || err.message.includes("payout commission") ? 400 : 500).send({ success: false, error: err.message });
    }
}
async function getPayouts(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    const userId = request.user?.id;
    if (!userId) {
        return reply.status(401).send({ success: false, error: "Unauthorized" });
    }
    try {
        const payouts = await request.tenantTx(async (tx) => {
            return await tx.select()
                .from(schema_js_1.affiliatePayouts)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.affiliatePayouts.tenantId, request.tenant.id), (0, drizzle_orm_1.eq)(schema_js_1.affiliatePayouts.userId, userId)))
                .orderBy((0, drizzle_orm_1.sql) `${schema_js_1.affiliatePayouts.createdAt} DESC`);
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
async function getStats(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    const userId = request.user?.id;
    if (!userId) {
        return reply.status(401).send({ success: false, error: "Unauthorized" });
    }
    try {
        const stats = await request.tenantTx(async (tx) => {
            // Find all affiliate records created by this user
            const userAffiliates = await tx.select({ id: schema_js_1.affiliates.id }).from(schema_js_1.affiliates).where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.affiliates.tenantId, request.tenant.id), (0, drizzle_orm_1.eq)(schema_js_1.affiliates.userId, userId)));
            if (userAffiliates.length === 0) {
                return {
                    clicksCount: 0,
                    conversionsCount: 0,
                    pendingCommission: 0,
                    approvedCommission: 0,
                    rejectedCommission: 0,
                    totalCommission: 0
                };
            }
            const affIds = userAffiliates.map((a) => a.id);
            // Clicks Count
            const clicksResult = await tx.select({
                count: (0, drizzle_orm_1.sql) `count(${schema_js_1.affiliateClicks.id})::int`
            })
                .from(schema_js_1.affiliateClicks)
                .where((0, drizzle_orm_1.inArray)(schema_js_1.affiliateClicks.affcodeId, affIds));
            const clicksCount = clicksResult[0]?.count || 0;
            // Submits Grouped by payoutStatus
            const submitsList = await tx.select({
                nominalCommission: schema_js_1.affiliateSubmits.nominalCommission,
                payoutStatus: schema_js_1.affiliateSubmits.payoutStatus
            })
                .from(schema_js_1.affiliateSubmits)
                .where((0, drizzle_orm_1.inArray)(schema_js_1.affiliateSubmits.affcodeId, affIds));
            let pendingCommission = 0;
            let approvedCommission = 0;
            let rejectedCommission = 0;
            let totalCommission = 0;
            submitsList.forEach((sub) => {
                const amt = parseFloat(sub.nominalCommission || "0");
                totalCommission += amt;
                if (sub.payoutStatus === "pending") {
                    pendingCommission += amt;
                }
                else if (sub.payoutStatus === "approved") {
                    approvedCommission += amt;
                }
                else if (sub.payoutStatus === "rejected") {
                    rejectedCommission += amt;
                }
            });
            return {
                clicksCount,
                conversionsCount: submitsList.length,
                pendingCommission,
                approvedCommission,
                rejectedCommission,
                totalCommission
            };
        });
        return reply.send({
            success: true,
            data: stats
        });
    }
    catch (err) {
        request.log.error(err);
        reply.status(500).send({ success: false, error: err.message });
    }
}
async function getSubmits(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    const userId = request.user?.id;
    if (!userId) {
        return reply.status(401).send({ success: false, error: "Unauthorized" });
    }
    const { status } = request.query;
    try {
        const list = await request.tenantTx(async (tx) => {
            const conditions = [
                (0, drizzle_orm_1.eq)(schema_js_1.affiliateSubmits.tenantId, request.tenant.id),
                (0, drizzle_orm_1.eq)(schema_js_1.affiliates.userId, userId)
            ];
            if (status) {
                conditions.push((0, drizzle_orm_1.eq)(schema_js_1.affiliateSubmits.payoutStatus, status));
            }
            return await tx.select({
                id: schema_js_1.affiliateSubmits.id,
                donationId: schema_js_1.affiliateSubmits.donationId,
                campaignId: schema_js_1.affiliateSubmits.campaignId,
                affcodeId: schema_js_1.affiliateSubmits.affcodeId,
                payoutStatus: schema_js_1.affiliateSubmits.payoutStatus,
                nominalCommission: schema_js_1.affiliateSubmits.nominalCommission,
                createdAt: schema_js_1.affiliateSubmits.createdAt
            })
                .from(schema_js_1.affiliateSubmits)
                .innerJoin(schema_js_1.affiliates, (0, drizzle_orm_1.eq)(schema_js_1.affiliateSubmits.affcodeId, schema_js_1.affiliates.id))
                .where((0, drizzle_orm_1.and)(...conditions))
                .orderBy((0, drizzle_orm_1.sql) `${schema_js_1.affiliateSubmits.createdAt} DESC`);
        });
        return reply.send({
            success: true,
            data: list
        });
    }
    catch (err) {
        request.log.error(err);
        reply.status(500).send({ success: false, error: err.message });
    }
}
// Zod schema for review payout requests
const reviewPayoutSchema = zod_1.z.object({
    status: zod_1.z.enum(["approved", "rejected"]),
    adminNote: zod_1.z.string().optional(),
    image: zod_1.z.string().optional()
});
async function reviewPayout(request, reply) {
    const { id } = request.params;
    if (!id) {
        return reply.status(400).send({ success: false, error: "Missing payout ID" });
    }
    try {
        const body = reviewPayoutSchema.parse(request.body);
        const { status, adminNote, image } = body;
        const bigIntId = BigInt(id);
        const updatedPayout = await request.tenantTx(async (tx) => {
            // Find the payout request
            const payoutList = await tx.select()
                .from(schema_js_1.affiliatePayouts)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.affiliatePayouts.tenantId, request.tenant.id), (0, drizzle_orm_1.eq)(schema_js_1.affiliatePayouts.id, bigIntId)))
                .limit(1);
            if (payoutList.length === 0) {
                throw new Error("Payout request not found");
            }
            const payout = payoutList[0];
            if (payout.status !== "pending") {
                throw new Error(`Payout request has already been ${payout.status}`);
            }
            // Update affiliate payout request status
            const updated = await tx.update(schema_js_1.affiliatePayouts)
                .set({
                status,
                adminNote: adminNote || null,
                image: image || null,
                updatedAt: new Date()
            })
                .where((0, drizzle_orm_1.eq)(schema_js_1.affiliatePayouts.id, bigIntId))
                .returning();
            // Get associated submit IDs
            const submitIds = payout.affSubmitIds;
            if (Array.isArray(submitIds) && submitIds.length > 0) {
                const bigIntSubmitIds = submitIds.map(sid => BigInt(sid));
                // If approved, update submits payoutStatus to 'approved'
                // If rejected, reset submits payoutStatus to 'pending' so fundraiser can request again
                const targetSubmitStatus = status === "approved" ? "approved" : "pending";
                await tx.update(schema_js_1.affiliateSubmits)
                    .set({
                    payoutStatus: targetSubmitStatus,
                    updatedAt: new Date()
                })
                    .where((0, drizzle_orm_1.inArray)(schema_js_1.affiliateSubmits.id, bigIntSubmitIds));
            }
            return updated[0];
        });
        return reply.send({
            success: true,
            message: `Affiliate payout request has been ${status}`,
            data: updatedPayout
        });
    }
    catch (err) {
        if (err instanceof zod_1.z.ZodError) {
            return reply.status(400).send({ success: false, error: "Validation error", details: err.errors });
        }
        request.log.error(err);
        reply.status(err.message.includes("not found") || err.message.includes("already been") ? 400 : 500).send({ success: false, error: err.message });
    }
}
