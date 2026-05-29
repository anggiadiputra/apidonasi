"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.addBlocklist = addBlocklist;
exports.getBlocklists = getBlocklists;
exports.deleteBlocklist = deleteBlocklist;
exports.generateToken = generateToken;
exports.getTokens = getTokens;
exports.deleteToken = deleteToken;
const schema_js_1 = require("../db/schema.js");
const drizzle_orm_1 = require("drizzle-orm");
const zod_1 = require("zod");
const crypto_1 = __importDefault(require("crypto"));
// Zod schema for blocklist creation
const createBlocklistSchema = zod_1.z.object({
    type: zod_1.z.enum(["ip", "whatsapp"]),
    value: zod_1.z.string().min(3),
    note: zod_1.z.string().optional()
});
async function addBlocklist(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    try {
        const body = createBlocklistSchema.parse(request.body);
        const userId = request.user?.id;
        // Check if duplicate blocklist exists
        const duplicate = await request.tenantTx(async (tx) => {
            return await tx.select()
                .from(schema_js_1.blocklists)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.blocklists.tenantId, request.tenant.id), (0, drizzle_orm_1.eq)(schema_js_1.blocklists.type, body.type), (0, drizzle_orm_1.eq)(schema_js_1.blocklists.value, body.value)))
                .limit(1);
        });
        if (duplicate.length > 0) {
            return reply.status(400).send({ success: false, error: "Entity is already blocklisted" });
        }
        const newBlock = await request.tenantTx(async (tx) => {
            return await tx.insert(schema_js_1.blocklists).values({
                tenantId: request.tenant.id,
                type: body.type,
                value: body.value,
                note: body.note || null,
                status: "blocked",
                createdBy: userId
            }).returning();
        });
        return reply.status(201).send({
            success: true,
            message: "Added to blocklist successfully",
            data: newBlock[0]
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
async function getBlocklists(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    try {
        const list = await request.tenantTx(async (tx) => {
            return await tx.select().from(schema_js_1.blocklists).where((0, drizzle_orm_1.eq)(schema_js_1.blocklists.tenantId, request.tenant.id));
        });
        return reply.send({ success: true, data: list });
    }
    catch (err) {
        request.log.error(err);
        reply.status(500).send({ success: false, error: err.message });
    }
}
async function deleteBlocklist(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    const { id } = request.params;
    if (!id || !/^\d+$/.test(id)) {
        return reply.status(400).send({ success: false, error: "Invalid or missing blocklist ID format" });
    }
    try {
        const deleted = await request.tenantTx(async (tx) => {
            return await tx.delete(schema_js_1.blocklists)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.blocklists.tenantId, request.tenant.id), (0, drizzle_orm_1.eq)(schema_js_1.blocklists.id, BigInt(id))))
                .returning();
        });
        if (deleted.length === 0) {
            return reply.status(404).send({ success: false, error: "Blocklist record not found" });
        }
        return reply.send({ success: true, message: "Removed from blocklist successfully" });
    }
    catch (err) {
        request.log.error(err);
        reply.status(500).send({ success: false, error: err.message });
    }
}
// Zod schema for API token generation
const generateTokenSchema = zod_1.z.object({
    name: zod_1.z.string().min(2),
    permissions: zod_1.z.object({
        read_campaigns: zod_1.z.boolean().default(true),
        write_donations: zod_1.z.boolean().default(true)
    }).default({ read_campaigns: true, write_donations: true }),
    expiresInDays: zod_1.z.number().int().positive().optional()
});
async function generateToken(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    try {
        const body = generateTokenSchema.parse(request.body);
        const userId = request.user?.id;
        // Generate secure API key
        const rawKey = `dja_pat_${crypto_1.default.randomBytes(24).toString("hex")}`;
        const tokenHash = crypto_1.default.createHash("sha256").update(rawKey).digest("hex");
        let expiresAt = null;
        if (body.expiresInDays) {
            expiresAt = new Date();
            expiresAt.setDate(expiresAt.getDate() + body.expiresInDays);
        }
        const tokenRecord = await request.tenantTx(async (tx) => {
            return await tx.insert(schema_js_1.apiTokens).values({
                tenantId: request.tenant.id,
                userId,
                name: body.name,
                tokenHash,
                permissions: body.permissions,
                expiresAt,
                isActive: true
            }).returning();
        });
        // Strip sensitive hash out of returned data structure
        const { tokenHash: _, ...safeData } = tokenRecord[0];
        return reply.status(201).send({
            success: true,
            message: "API key generated successfully. Copy the key now as you won't be able to retrieve it again.",
            token: rawKey,
            data: safeData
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
async function getTokens(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    try {
        const tokensList = await request.tenantTx(async (tx) => {
            return await tx.select({
                id: schema_js_1.apiTokens.id,
                name: schema_js_1.apiTokens.name,
                permissions: schema_js_1.apiTokens.permissions,
                expiresAt: schema_js_1.apiTokens.expiresAt,
                lastUsedAt: schema_js_1.apiTokens.lastUsedAt,
                isActive: schema_js_1.apiTokens.isActive,
                createdAt: schema_js_1.apiTokens.createdAt
            })
                .from(schema_js_1.apiTokens)
                .where((0, drizzle_orm_1.eq)(schema_js_1.apiTokens.tenantId, request.tenant.id));
        });
        return reply.send({ success: true, data: tokensList });
    }
    catch (err) {
        request.log.error(err);
        reply.status(500).send({ success: false, error: err.message });
    }
}
async function deleteToken(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    const { id } = request.params;
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!id || !uuidRegex.test(id)) {
        return reply.status(400).send({ success: false, error: "Invalid or missing token ID format" });
    }
    try {
        const deleted = await request.tenantTx(async (tx) => {
            return await tx.delete(schema_js_1.apiTokens)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.apiTokens.tenantId, request.tenant.id), (0, drizzle_orm_1.eq)(schema_js_1.apiTokens.id, id)))
                .returning();
        });
        if (deleted.length === 0) {
            return reply.status(404).send({ success: false, error: "API token not found" });
        }
        return reply.send({ success: true, message: "API key revoked successfully" });
    }
    catch (err) {
        request.log.error(err);
        reply.status(500).send({ success: false, error: err.message });
    }
}
