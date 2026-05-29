"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.tenantMiddleware = tenantMiddleware;
const index_js_1 = require("../db/index.js");
const schema_js_1 = require("../db/schema.js");
const drizzle_orm_1 = require("drizzle-orm");
// Simple memory cache for tenant details to prevent querying database on every request
const tenantCache = new Map();
async function tenantMiddleware(request, reply) {
    // Extract slug from domain/header
    const host = request.headers.host || "";
    const tenantSlugHeader = request.headers["x-tenant-slug"];
    const tenantDomainHeader = request.headers["x-tenant-domain"];
    let slug = "";
    if (tenantSlugHeader) {
        slug = tenantSlugHeader;
    }
    else if (tenantDomainHeader) {
        // E.g., donasi.yayasan.org
        slug = tenantDomainHeader.split(".")[0];
    }
    else if (host.includes(".saasdonasi.id")) {
        slug = host.split(".")[0];
    }
    else {
        // Default fallback or admin portal
        slug = "platform";
    }
    // Super Admin / Platform level request
    if (slug === "platform" || slug === "admin") {
        request.tenantTx = async (callback) => {
            return await callback(index_js_1.db);
        };
        return;
    }
    // Lookup in cache first
    let tenant = tenantCache.get(slug);
    if (!tenant) {
        // Query database for tenant
        const result = await index_js_1.db
            .select({ id: schema_js_1.tenants.id, slug: schema_js_1.tenants.slug, name: schema_js_1.tenants.name })
            .from(schema_js_1.tenants)
            .where((0, drizzle_orm_1.eq)(schema_js_1.tenants.slug, slug))
            .limit(1);
        if (result.length === 0) {
            reply.status(404).send({
                success: false,
                error: `Tenant not found for domain/slug: ${slug}`,
            });
            return;
        }
        tenant = {
            id: result[0].id,
            slug: result[0].slug,
            name: result[0].name,
        };
        // Cache the tenant details
        tenantCache.set(slug, tenant);
    }
    // Attach tenant to request
    request.tenant = tenant;
    // Decorate request with scoped tenant database transaction context
    request.tenantTx = async (callback) => {
        return await (0, index_js_1.withTenantTransaction)(tenant.id, callback);
    };
}
