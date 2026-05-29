import { FastifyInstance } from "fastify";
import { db } from "../db/index.js";
import { tenants } from "../db/schema.js";
import { eq } from "drizzle-orm";
import { requireAuth } from "./auth.routes.js";

export async function tenantRoutes(fastify: FastifyInstance) {
  // ----------------------------------------------------------------
  // Root welcome (global)
  // ----------------------------------------------------------------
  fastify.get("/", {
    schema: {
      tags: ["Tenant Management"],
      summary: "API root — welcome message",
      security: [],
    }
  }, async () => {
    return { success: true, message: "Welcome to Saas Donasi SaaS API Server" };
  });

  // ----------------------------------------------------------------
  // Health Check (global)
  // ----------------------------------------------------------------
  fastify.get("/health", {
    schema: {
      tags: ["Tenant Management"],
      summary: "Server health check",
      security: [],
    }
  }, async () => {
    return { status: "OK", timestamp: new Date().toISOString() };
  });

  // ----------------------------------------------------------------
  // Register a new tenant (SaaS onboarding, global scope)
  // ----------------------------------------------------------------
  fastify.post("/api/v1/tenants/register", {
    schema: {
      tags: ["Tenant Management"],
      summary: "Register a new tenant (SaaS onboarding)",
      description: "Creates a new tenant record with status 'pending'. The tenant slug must be unique and will be used as the subdomain.",
      security: [],
    }
  }, async (request, reply) => {
    const body = request.body as any;

    try {
      const newTenant = await db.insert(tenants).values({
        slug: body.slug,
        name: body.name,
        email: body.email,
        branding: body.branding || {},
        status: "pending",
      }).returning();

      return {
        success: true,
        message: "Tenant successfully registered. Please verify your email.",
        data: newTenant?.[0],
      };
    } catch (err: any) {
      fastify.log.error(err);
      reply.status(500).send({ success: false, error: err.message });
    }
  });

  // ----------------------------------------------------------------
  // Get Tenant Branding (tenant-scoped)
  // ----------------------------------------------------------------
  fastify.get("/api/v1/tenant/branding", {
    schema: {
      tags: ["Tenant Management"],
      summary: "Get tenant branding configuration (colors, logo, name)",
      description: "Returns the tenant's branding settings (logo, primary color, name, etc.). Requires X-Tenant-Slug header.",
    }
  }, async (request, reply) => {
    if (!request.tenant) {
      return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }

    const tenantDetails = await request.tenantTx(async (tx) => {
      return await tx
        .select()
        .from(tenants)
        .where(eq(tenants.id, request.tenant!.id))
        .limit(1);
    });

    return {
      success: true,
      data: {
        id: request.tenant.id,
        slug: request.tenant.slug,
        name: request.tenant.name,
        branding: tenantDetails[0].branding,
      },
    };
  });

  // ----------------------------------------------------------------
  // Update Tenant Branding (tenant-scoped, owner only)
  // ----------------------------------------------------------------
  fastify.put("/api/v1/tenant/branding", {
    preValidation: [requireAuth(["tenant_owner"])],
    schema: {
      tags: ["Tenant Management"],
      summary: "Update tenant branding (logo, colors, name)",
      description: "Updates the tenant's branding settings. Only the tenant owner can modify branding.",
    }
  }, async (request, reply) => {
    if (!request.tenant) {
      return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }

    const body = request.body as any;

    try {
      const updated = await request.tenantTx(async (tx) => {
        return await tx
          .update(tenants)
          .set({
            branding: body.branding,
            updatedAt: new Date(),
          })
          .where(eq(tenants.id, request.tenant!.id))
          .returning();
      });

      return {
        success: true,
        message: "Branding updated successfully",
        data: {
          id: updated[0].id,
          slug: updated[0].slug,
          name: updated[0].name,
          branding: updated[0].branding,
        },
      };
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({ success: false, error: err.message });
    }
  });

  // ----------------------------------------------------------------
  // Get Tenant Profile / Info (tenant-scoped, authenticated)
  // ----------------------------------------------------------------
  fastify.get("/api/v1/tenant/info", {
    preValidation: [requireAuth()],
    schema: {
      tags: ["Tenant Management"],
      summary: "Get current tenant info and subscription status",
      description: "Returns the tenant's profile, subscription plan, escrow balance, and KYC status.",
    }
  }, async (request, reply) => {
    if (!request.tenant) {
      return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }

    const tenantDetails = await request.tenantTx(async (tx) => {
      return await tx
        .select()
        .from(tenants)
        .where(eq(tenants.id, request.tenant!.id))
        .limit(1);
    });

    if (tenantDetails.length === 0) {
      return reply.status(404).send({ success: false, error: "Tenant not found" });
    }

    const t = tenantDetails[0];

    return {
      success: true,
      data: {
        id: t.id,
        slug: t.slug,
        name: t.name,
        email: t.email,
        status: t.status,
        escrowBalance: t.escrowBalance,
        subscription: t.subscription,
        branding: t.branding,
        createdAt: t.createdAt,
      },
    };
  });
}
