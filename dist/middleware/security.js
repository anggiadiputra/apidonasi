"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireApiPermission = void 0;
exports.antiSpamLimiter = antiSpamLimiter;
exports.authenticateApiKey = authenticateApiKey;
const index_js_1 = require("../db/index.js");
const schema_js_1 = require("../db/schema.js");
const drizzle_orm_1 = require("drizzle-orm");
const crypto_1 = __importDefault(require("crypto"));
// In-memory caches for rate-limiting and anti-spam
const ipLimits = new Map(); // ip -> timestamps of checkouts
const waLimits = new Map(); // wa -> timestamps of checkouts
const duplicateRequests = new Map(); // ip -> request details
async function antiSpamLimiter(request, reply) {
    if (!request.tenant) {
        return; // only runs within tenant scope
    }
    const body = request.body;
    if (!body)
        return;
    const { whatsapp, nominal, campaignSlug } = body;
    const ip = request.ip || "";
    // 1. Validate WhatsApp Number format (clean international format: starts with 628 for ID or 60 for MY, between 9 and 15 digits)
    if (whatsapp) {
        const waClean = whatsapp.replace(/\D/g, "");
        const isValidWa = /^(628\d{8,12}|60\d{8,11})$/.test(waClean);
        if (!isValidWa) {
            return reply.status(400).send({
                success: false,
                error: "Invalid WhatsApp number format. Must use international format starting with 628 (Indonesia) or 60 (Malaysia)."
            });
        }
    }
    // 2. Check Database Blocklist (check both IP and WhatsApp) safely
    const blockConditions = [
        (0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.blocklists.type, "ip"), (0, drizzle_orm_1.eq)(schema_js_1.blocklists.value, ip))
    ];
    if (whatsapp) {
        blockConditions.push((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.blocklists.type, "whatsapp"), (0, drizzle_orm_1.eq)(schema_js_1.blocklists.value, whatsapp)));
    }
    const isBlocked = await request.tenantTx(async (tx) => {
        const list = await tx.select()
            .from(schema_js_1.blocklists)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.blocklists.tenantId, request.tenant.id), (0, drizzle_orm_1.eq)(schema_js_1.blocklists.status, "blocked"), (0, drizzle_orm_1.or)(...blockConditions)))
            .limit(1);
        return list.length > 0;
    });
    if (isBlocked) {
        return reply.status(403).send({
            success: false,
            error: "Your IP address or WhatsApp number is blocked by the administrator."
        });
    }
    // 3. Sliding Window Rate Limiting (per IP: max 5 checkouts / 5 minutes)
    const now = Date.now();
    const fiveMinAgo = now - 5 * 60 * 1000;
    const isLocalhost = ip === "127.0.0.1" || ip === "::1" || ip === "localhost";
    if (!isLocalhost) {
        let ipTimestamps = ipLimits.get(ip) || [];
        ipTimestamps = ipTimestamps.filter(ts => ts > fiveMinAgo);
        if (ipTimestamps.length >= 5) {
            return reply.status(429).send({
                success: false,
                error: "Rate limit exceeded: Maximum 5 checkouts per 5 minutes per IP address."
            });
        }
        ipTimestamps.push(now);
        ipLimits.set(ip, ipTimestamps);
    }
    // 4. Sliding Window Rate Limiting (per WhatsApp: max 3 checkouts / 10 minutes)
    if (whatsapp) {
        const tenMinAgo = now - 10 * 60 * 1000;
        let waTimestamps = waLimits.get(whatsapp) || [];
        waTimestamps = waTimestamps.filter(ts => ts > tenMinAgo);
        if (waTimestamps.length >= 3) {
            return reply.status(429).send({
                success: false,
                error: "Rate limit exceeded: Maximum 3 checkouts per 10 minutes per WhatsApp number."
            });
        }
        waTimestamps.push(now);
        waLimits.set(whatsapp, waTimestamps);
    }
    // 5. Anti-Spam Duplicate form submissions (same IP, same campaign, same nominal within 60 seconds)
    if (campaignSlug && nominal) {
        const dupKey = `${ip}-${campaignSlug}`;
        const lastRequest = duplicateRequests.get(dupKey);
        if (lastRequest && (now - lastRequest.timestamp < 60 * 1000) && lastRequest.nominal === nominal) {
            return reply.status(400).send({
                success: false,
                error: "Duplicate submission detected. Please wait 1 minute before submitting the exact same donation again."
            });
        }
        duplicateRequests.set(dupKey, { timestamp: now, campaignSlug, nominal });
    }
    // 6. Memory Leak Cleanup (run occasionally when Map size grows large)
    if (ipLimits.size > 5000) {
        const cutoff = Date.now() - 10 * 60 * 1000;
        for (const [key, ts] of ipLimits.entries()) {
            const valid = ts.filter(t => t > cutoff);
            if (valid.length === 0)
                ipLimits.delete(key);
            else
                ipLimits.set(key, valid);
        }
    }
    if (waLimits.size > 5000) {
        const cutoff = Date.now() - 20 * 60 * 1000;
        for (const [key, ts] of waLimits.entries()) {
            const valid = ts.filter(t => t > cutoff);
            if (valid.length === 0)
                waLimits.delete(key);
            else
                waLimits.set(key, valid);
        }
    }
    if (duplicateRequests.size > 5000) {
        const cutoff = Date.now() - 5 * 60 * 1000;
        for (const [key, req] of duplicateRequests.entries()) {
            if (req.timestamp < cutoff)
                duplicateRequests.delete(key);
        }
    }
}
async function authenticateApiKey(request, reply) {
    const authHeader = request.headers["authorization"] || request.headers["x-api-key"];
    if (!authHeader) {
        return reply.status(401).send({ success: false, error: "API key is required" });
    }
    let token = "";
    if (authHeader.startsWith("Bearer ")) {
        token = authHeader.substring(7);
    }
    else {
        token = authHeader;
    }
    try {
        // Hash token using SHA-256
        const tokenHash = crypto_1.default.createHash("sha256").update(token).digest("hex");
        // Fetch token bypassing tenant RLS context first (so we find its tenantId)
        const tokenRecord = await (0, index_js_1.withBypassRLSTransaction)(async (tx) => {
            const records = await tx.select()
                .from(schema_js_1.apiTokens)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.apiTokens.tokenHash, tokenHash), (0, drizzle_orm_1.eq)(schema_js_1.apiTokens.isActive, true)))
                .limit(1);
            return records[0];
        });
        if (!tokenRecord) {
            return reply.status(401).send({ success: false, error: "Invalid API key" });
        }
        if (tokenRecord.expiresAt && new Date() > tokenRecord.expiresAt) {
            return reply.status(401).send({ success: false, error: "API key has expired" });
        }
        // Fetch tenant details
        const tenantRecord = await (0, index_js_1.withBypassRLSTransaction)(async (tx) => {
            const list = await tx.select()
                .from(schema_js_1.tenants)
                .where((0, drizzle_orm_1.eq)(schema_js_1.tenants.id, tokenRecord.tenantId))
                .limit(1);
            return list[0];
        });
        if (!tenantRecord) {
            return reply.status(401).send({ success: false, error: "Tenant not active or not found" });
        }
        // Attach tenant and user to request
        request.tenant = {
            id: tenantRecord.id,
            slug: tenantRecord.slug,
            name: tenantRecord.name
        };
        request.user = {
            id: tokenRecord.userId || "api_user",
            role: "staff", // treat as staff or custom API role
            permissions: tokenRecord.permissions
        };
        request.tenantTx = async (callback) => {
            return await (0, index_js_1.withTenantTransaction)(tenantRecord.id, callback);
        };
        // Update last_used_at timestamp in background
        (0, index_js_1.withBypassRLSTransaction)(async (tx) => {
            await tx.update(schema_js_1.apiTokens).set({ lastUsedAt: new Date() }).where((0, drizzle_orm_1.eq)(schema_js_1.apiTokens.id, tokenRecord.id));
        }).catch(err => request.log.error({ err }, "Failed to update api token lastUsedAt"));
    }
    catch (err) {
        request.log.error(err);
        return reply.status(500).send({ success: false, error: "Authentication internal error" });
    }
}
// Permissions check helper middleware
const requireApiPermission = (requiredPermission) => {
    return async (request, reply) => {
        const userPermissions = request.user?.permissions;
        if (userPermissions && userPermissions[requiredPermission] === false) {
            return reply.status(403).send({
                success: false,
                error: `Forbidden: API key does not have '${requiredPermission}' permission`
            });
        }
    };
};
exports.requireApiPermission = requireApiPermission;
