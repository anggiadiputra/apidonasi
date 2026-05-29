"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createCampaign = createCampaign;
exports.getCampaigns = getCampaigns;
exports.getCampaignDetail = getCampaignDetail;
exports.updateCampaign = updateCampaign;
exports.deleteCampaign = deleteCampaign;
exports.addCampaignUpdate = addCampaignUpdate;
const schema_js_1 = require("../db/schema.js");
const drizzle_orm_1 = require("drizzle-orm");
const crypto_1 = __importDefault(require("crypto"));
const zod_1 = require("zod");
const createCampaignSchema = zod_1.z.object({
    title: zod_1.z.string().min(5),
    slug: zod_1.z.string().min(3),
    target: zod_1.z.number().positive().optional(),
    minDonation: zod_1.z.number().positive().optional(),
    maxDonation: zod_1.z.number().positive().optional(),
    formType: zod_1.z.number().int().optional(),
    csRotatorConfig: zod_1.z.record(zod_1.z.any()).optional(),
    formConfig: zod_1.z.record(zod_1.z.any()).optional()
});
const updateCampaignSchema = createCampaignSchema.partial();
async function createCampaign(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    try {
        const validatedData = createCampaignSchema.parse(request.body);
        const { title, slug, target, minDonation, maxDonation, formType, csRotatorConfig, formConfig } = validatedData;
        const campaignId = `CMP-${crypto_1.default.randomBytes(3).toString('hex').toUpperCase()}`;
        const newId = Date.now(); // using Date.now() for bigint pk mockup
        const newCampaign = await request.tenantTx(async (tx) => {
            return await tx.insert(schema_js_1.campaigns).values({
                id: newId,
                tenantId: request.tenant.id,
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
    }
    catch (err) {
        if (err instanceof zod_1.z.ZodError) {
            return reply.status(400).send({ success: false, error: "Validation error", details: err.errors });
        }
        request.log.error(err);
        reply.status(500).send({ success: false, error: err.message });
    }
}
async function getCampaigns(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    try {
        const list = await request.tenantTx(async (tx) => {
            return await tx.select().from(schema_js_1.campaigns).where((0, drizzle_orm_1.eq)(schema_js_1.campaigns.tenantId, request.tenant.id));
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
async function getCampaignDetail(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    const { slug } = request.params;
    try {
        const detail = await request.tenantTx(async (tx) => {
            return await tx
                .select()
                .from(schema_js_1.campaigns)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.campaigns.tenantId, request.tenant.id), (0, drizzle_orm_1.eq)(schema_js_1.campaigns.slug, slug)))
                .limit(1);
        });
        if (detail.length === 0) {
            return reply.status(404).send({ success: false, error: "Campaign not found" });
        }
        return reply.send({
            success: true,
            data: detail[0]
        });
    }
    catch (err) {
        request.log.error(err);
        reply.status(500).send({ success: false, error: err.message });
    }
}
async function updateCampaign(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    const { id } = request.params; // Bigint ID or CampaignId
    try {
        const validatedData = updateCampaignSchema.parse(request.body);
        // Convert target back to string for numeric DB column if it exists
        const dbUpdateData = { ...validatedData, updatedAt: new Date() };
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
            return await tx.update(schema_js_1.campaigns)
                .set(dbUpdateData)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.campaigns.tenantId, request.tenant.id), (0, drizzle_orm_1.eq)(schema_js_1.campaigns.id, BigInt(id))))
                .returning();
        });
        if (updated.length === 0) {
            return reply.status(404).send({ success: false, error: "Campaign not found" });
        }
        return reply.send({
            success: true,
            data: updated[0]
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
async function deleteCampaign(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    const { id } = request.params;
    try {
        const deleted = await request.tenantTx(async (tx) => {
            return await tx.delete(schema_js_1.campaigns)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.campaigns.tenantId, request.tenant.id), (0, drizzle_orm_1.eq)(schema_js_1.campaigns.id, BigInt(id))))
                .returning();
        });
        if (deleted.length === 0) {
            return reply.status(404).send({ success: false, error: "Campaign not found" });
        }
        return reply.send({
            success: true,
            message: "Campaign deleted successfully"
        });
    }
    catch (err) {
        request.log.error(err);
        reply.status(500).send({ success: false, error: err.message });
    }
}
async function addCampaignUpdate(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    const { id } = request.params; // Campaign Bigint ID
    const { title, content } = request.body;
    try {
        const newUpdate = await request.tenantTx(async (tx) => {
            // Find campaign by bigint id to get campaignId string
            const campaignList = await tx
                .select()
                .from(schema_js_1.campaigns)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.campaigns.tenantId, request.tenant.id), (0, drizzle_orm_1.eq)(schema_js_1.campaigns.id, BigInt(id))))
                .limit(1);
            if (campaignList.length === 0) {
                throw new Error("Campaign not found");
            }
            const campaign = campaignList[0];
            return await tx.insert(schema_js_1.campaignUpdates).values({
                tenantId: request.tenant.id,
                campaignId: campaign.campaignId,
                title,
                information: content,
                userId: request.user?.id || null
            }).returning();
        });
        return reply.status(201).send({
            success: true,
            data: newUpdate[0]
        });
    }
    catch (err) {
        request.log.error(err);
        if (err.message === "Campaign not found") {
            return reply.status(404).send({ success: false, error: err.message });
        }
        reply.status(500).send({ success: false, error: err.message });
    }
}
