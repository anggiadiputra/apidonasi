import { FastifyRequest, FastifyReply } from "fastify";
import { db } from "../db/index.js";
import { blocklists, apiTokens } from "../db/schema.js";
import { eq, and } from "drizzle-orm";
import { z } from "zod";
import crypto from "crypto";

// Zod schema for blocklist creation
const createBlocklistSchema = z.object({
  type: z.enum(["ip", "whatsapp"]),
  value: z.string().min(3),
  note: z.string().optional()
});

export async function addBlocklist(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }

  try {
    const body = createBlocklistSchema.parse(request.body);
    const userId = (request.user as any)?.id;

    // Check if duplicate blocklist exists
    const duplicate = await request.tenantTx(async (tx) => {
      return await tx.select()
        .from(blocklists)
        .where(and(
          eq(blocklists.tenantId, request.tenant!.id),
          eq(blocklists.type, body.type),
          eq(blocklists.value, body.value)
        ))
        .limit(1);
    });

    if (duplicate.length > 0) {
      return reply.status(400).send({ success: false, error: "Entity is already blocklisted" });
    }

    const newBlock = await request.tenantTx(async (tx) => {
      return await tx.insert(blocklists).values({
        tenantId: request.tenant!.id,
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
  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return reply.status(400).send({ success: false, error: "Validation error", details: err.errors });
    }
    request.log.error(err);
    reply.status(500).send({ success: false, error: err.message });
  }
}

export async function getBlocklists(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }

  try {
    const list = await request.tenantTx(async (tx) => {
      return await tx.select().from(blocklists).where(eq(blocklists.tenantId, request.tenant!.id));
    });
    return reply.send({ success: true, data: list });
  } catch (err: any) {
    request.log.error(err);
    reply.status(500).send({ success: false, error: err.message });
  }
}

export async function deleteBlocklist(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }

  const { id } = request.params as any;
  if (!id || !/^\d+$/.test(id)) {
    return reply.status(400).send({ success: false, error: "Invalid or missing blocklist ID format" });
  }

  try {
    const deleted = await request.tenantTx(async (tx) => {
      return await tx.delete(blocklists)
        .where(and(
          eq(blocklists.tenantId, request.tenant!.id),
          eq(blocklists.id, BigInt(id))
        ))
        .returning();
    });

    if (deleted.length === 0) {
      return reply.status(404).send({ success: false, error: "Blocklist record not found" });
    }

    return reply.send({ success: true, message: "Removed from blocklist successfully" });
  } catch (err: any) {
    request.log.error(err);
    reply.status(500).send({ success: false, error: err.message });
  }
}

// Zod schema for API token generation
const generateTokenSchema = z.object({
  name: z.string().min(2),
  permissions: z.object({
    read_campaigns: z.boolean().default(true),
    write_donations: z.boolean().default(true)
  }).default({ read_campaigns: true, write_donations: true }),
  expiresInDays: z.number().int().positive().optional()
});

export async function generateToken(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }

  try {
    const body = generateTokenSchema.parse(request.body);
    const userId = (request.user as any)?.id;

    // Generate secure API key
    const rawKey = `dja_pat_${crypto.randomBytes(24).toString("hex")}`;
    const tokenHash = crypto.createHash("sha256").update(rawKey).digest("hex");

    let expiresAt: Date | null = null;
    if (body.expiresInDays) {
      expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + body.expiresInDays);
    }

    const tokenRecord = await request.tenantTx(async (tx) => {
      return await tx.insert(apiTokens).values({
        tenantId: request.tenant!.id,
        userId,
        name: body.name,
        tokenHash,
        permissions: body.permissions,
        expiresAt,
        isActive: true
      }).returning();
    });

    // Strip sensitive hash out of returned data structure
    const { tokenHash: _, ...safeData } = tokenRecord[0] as any;

    return reply.status(201).send({
      success: true,
      message: "API key generated successfully. Copy the key now as you won't be able to retrieve it again.",
      token: rawKey,
      data: safeData
    });
  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return reply.status(400).send({ success: false, error: "Validation error", details: err.errors });
    }
    request.log.error(err);
    reply.status(500).send({ success: false, error: err.message });
  }
}

export async function getTokens(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }

  try {
    const tokensList = await request.tenantTx(async (tx) => {
      return await tx.select({
        id: apiTokens.id,
        name: apiTokens.name,
        permissions: apiTokens.permissions,
        expiresAt: apiTokens.expiresAt,
        lastUsedAt: apiTokens.lastUsedAt,
        isActive: apiTokens.isActive,
        createdAt: apiTokens.createdAt
      })
      .from(apiTokens)
      .where(eq(apiTokens.tenantId, request.tenant!.id));
    });

    return reply.send({ success: true, data: tokensList });
  } catch (err: any) {
    request.log.error(err);
    reply.status(500).send({ success: false, error: err.message });
  }
}

export async function deleteToken(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }

  const { id } = request.params as any;
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!id || !uuidRegex.test(id)) {
    return reply.status(400).send({ success: false, error: "Invalid or missing token ID format" });
  }

  try {
    const deleted = await request.tenantTx(async (tx) => {
      return await tx.delete(apiTokens)
        .where(and(
          eq(apiTokens.tenantId, request.tenant!.id),
          eq(apiTokens.id, id)
        ))
        .returning();
    });

    if (deleted.length === 0) {
      return reply.status(404).send({ success: false, error: "API token not found" });
    }

    return reply.send({ success: true, message: "API key revoked successfully" });
  } catch (err: any) {
    request.log.error(err);
    reply.status(500).send({ success: false, error: err.message });
  }
}
