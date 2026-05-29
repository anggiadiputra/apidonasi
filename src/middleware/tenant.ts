import { FastifyRequest, FastifyReply } from "fastify";
import { db, withTenantTransaction } from "../db/index.js";
import { tenants } from "../db/schema.js";
import { eq } from "drizzle-orm";

// Extend Fastify types
declare module "fastify" {
  interface FastifyRequest {
    tenant?: {
      id: string;
      slug: string;
      name: string;
    };
    tenantTx: <T>(callback: (tx: any) => Promise<T>) => Promise<T>;
  }
}

// Simple memory cache for tenant details to prevent querying database on every request
const tenantCache = new Map<string, { id: string; slug: string; name: string }>();

export async function tenantMiddleware(request: FastifyRequest, reply: FastifyReply) {
  // Extract slug from domain/header
  const host = request.headers.host || "";
  const tenantSlugHeader = request.headers["x-tenant-slug"] as string;
  const tenantDomainHeader = request.headers["x-tenant-domain"] as string;

  let slug = "";

  if (tenantSlugHeader) {
    slug = tenantSlugHeader;
  } else if (tenantDomainHeader) {
    // E.g., donasi.yayasan.org
    slug = tenantDomainHeader.split(".")[0]; 
  } else if (host.includes(".saasdonasi.id")) {
    slug = host.split(".")[0];
  } else {
    // Default fallback or admin portal
    slug = "platform";
  }

  // Super Admin / Platform level request
  if (slug === "platform" || slug === "admin") {
    request.tenantTx = async (callback) => {
      return await callback(db);
    };
    return;
  }

  // Lookup in cache first
  let tenant = tenantCache.get(slug);

  if (!tenant) {
    // Query database for tenant
    const result = await db
      .select({ id: tenants.id, slug: tenants.slug, name: tenants.name })
      .from(tenants)
      .where(eq(tenants.slug, slug))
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
  request.tenantTx = async <T>(callback: (tx: any) => Promise<T>): Promise<T> => {
    return await withTenantTransaction(tenant!.id, callback);
  };
}
