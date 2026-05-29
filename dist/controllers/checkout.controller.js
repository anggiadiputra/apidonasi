"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.processCheckout = processCheckout;
const schema_js_1 = require("../db/schema.js");
const drizzle_orm_1 = require("drizzle-orm");
const zod_1 = require("zod");
const crypto_1 = __importDefault(require("crypto"));
const cs_rotator_js_1 = require("../utils/cs-rotator.js");
const checkoutSchema = zod_1.z.object({
    campaignSlug: zod_1.z.string(),
    name: zod_1.z.string().min(2),
    email: zod_1.z.string().email().optional().or(zod_1.z.literal('')),
    whatsapp: zod_1.z.string().min(9),
    nominal: zod_1.z.number().positive(),
    paymentGateway: zod_1.z.string(), // e.g., 'midtrans', 'tripay', 'moota', 'ipaymu', 'flip', 'remitcepat'
    paymentMethod: zod_1.z.string(),
    settlementType: zod_1.z.enum(["direct", "escrow"]).default("escrow"),
    referralCode: zod_1.z.string().optional(),
    utm_source: zod_1.z.string().optional(),
    utm_medium: zod_1.z.string().optional(),
    utm_campaign: zod_1.z.string().optional()
});
async function processCheckout(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    try {
        const validatedData = checkoutSchema.parse(request.body);
        const { campaignSlug, name, email, whatsapp, nominal, paymentGateway, paymentMethod, settlementType, referralCode, utm_source, utm_medium, utm_campaign } = validatedData;
        // Get Campaign Details
        const campaignList = await request.tenantTx(async (tx) => {
            return await tx.select().from(schema_js_1.campaigns).where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.campaigns.tenantId, request.tenant.id), (0, drizzle_orm_1.eq)(schema_js_1.campaigns.slug, campaignSlug))).limit(1);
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
        let csId = null;
        if (campaign.csRotatorConfig && campaign.csRotatorConfig !== "{}") {
            try {
                const config = JSON.parse(campaign.csRotatorConfig);
                if (Array.isArray(config) && config.length > 0) {
                    // Get today's donations for this campaign grouped by CS
                    const today = new Date();
                    today.setHours(0, 0, 0, 0);
                    const donationsList = await request.tenantTx(async (tx) => {
                        return await tx.select({ csId: schema_js_1.donations.csId }).from(schema_js_1.donations).where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.donations.tenantId, request.tenant.id), (0, drizzle_orm_1.eq)(schema_js_1.donations.campaignId, campaign.campaignId) // Using campaignId text
                        // Ideally also check createdAt >= today
                        ));
                    });
                    const donationsToday = {};
                    for (const d of donationsList) {
                        if (d.csId) {
                            donationsToday[d.csId] = (donationsToday[d.csId] || 0) + 1;
                        }
                    }
                    csId = (0, cs_rotator_js_1.rotateCS)(config, donationsToday);
                }
            }
            catch (e) {
                request.log.error({ err: e }, "CS Rotator error");
            }
        }
        // Check if referralCode is provided to attribute to a fundraiser
        let affUserId = null;
        if (referralCode) {
            const affiliateList = await request.tenantTx(async (tx) => {
                return await tx.select()
                    .from(schema_js_1.affiliates)
                    .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.affiliates.tenantId, request.tenant.id), (0, drizzle_orm_1.eq)(schema_js_1.affiliates.affCode, referralCode), (0, drizzle_orm_1.eq)(schema_js_1.affiliates.campaignId, campaign.campaignId), (0, drizzle_orm_1.eq)(schema_js_1.affiliates.isActive, true)))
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
        const invoiceId = `INV-${crypto_1.default.randomBytes(4).toString('hex').toUpperCase()}`;
        const newId = Date.now();
        const newDonation = await request.tenantTx(async (tx) => {
            const donation = await tx.insert(schema_js_1.donations).values({
                id: newId,
                tenantId: request.tenant.id,
                campaignId: campaign.campaignId,
                invoiceId,
                userId: request.user?.id || null, // if logged in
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
                const tenantRec = await tx.select().from(schema_js_1.tenants).where((0, drizzle_orm_1.eq)(schema_js_1.tenants.id, request.tenant.id)).limit(1);
                if (tenantRec.length > 0) {
                    const current = parseFloat(tenantRec[0].escrowBalance);
                    const added = parseFloat(netAmount.toString());
                    await tx.update(schema_js_1.tenants)
                        .set({ escrowBalance: (current + added).toString() })
                        .where((0, drizzle_orm_1.eq)(schema_js_1.tenants.id, request.tenant.id));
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
    }
    catch (err) {
        if (err instanceof zod_1.z.ZodError) {
            return reply.status(400).send({ success: false, error: "Validation error", details: err.errors });
        }
        request.log.error(err);
        reply.status(500).send({ success: false, error: err.message });
    }
}
