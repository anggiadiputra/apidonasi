import { FastifyRequest, FastifyReply } from "fastify";
import { db, withBypassRLSTransaction, withTenantTransaction } from "../db/index.js";
import { blocklists, apiTokens, tenants } from "../db/schema.js";
import { eq, and, or, sql } from "drizzle-orm";
import crypto from "crypto";

// In-memory caches for rate-limiting and anti-spam
const ipLimits = new Map<string, number[]>(); // ip -> timestamps of checkouts
const waLimits = new Map<string, number[]>(); // wa -> timestamps of checkouts
const duplicateRequests = new Map<string, { timestamp: number; campaignSlug: string; nominal: number }>(); // ip -> request details

export async function antiSpamLimiter(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return; // only runs within tenant scope
  }

  const body = request.body as any;
  if (!body) return;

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
    and(eq(blocklists.type, "ip"), eq(blocklists.value, ip))
  ];
  if (whatsapp) {
    blockConditions.push(and(eq(blocklists.type, "whatsapp"), eq(blocklists.value, whatsapp)));
  }

  const isBlocked = await request.tenantTx(async (tx) => {
    const list = await tx.select()
      .from(blocklists)
      .where(and(
        eq(blocklists.tenantId, request.tenant!.id),
        eq(blocklists.status, "blocked"),
        or(...blockConditions)
      ))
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
      if (valid.length === 0) ipLimits.delete(key);
      else ipLimits.set(key, valid);
    }
  }
  if (waLimits.size > 5000) {
    const cutoff = Date.now() - 20 * 60 * 1000;
    for (const [key, ts] of waLimits.entries()) {
      const valid = ts.filter(t => t > cutoff);
      if (valid.length === 0) waLimits.delete(key);
      else waLimits.set(key, valid);
    }
  }
  if (duplicateRequests.size > 5000) {
    const cutoff = Date.now() - 5 * 60 * 1000;
    for (const [key, req] of duplicateRequests.entries()) {
      if (req.timestamp < cutoff) duplicateRequests.delete(key);
    }
  }
}

export async function authenticateApiKey(request: FastifyRequest, reply: FastifyReply) {
  const authHeader = request.headers["authorization"] || request.headers["x-api-key"] as string;
  if (!authHeader) {
    return reply.status(401).send({ success: false, error: "API key is required" });
  }

  let token = "";
  if (authHeader.startsWith("Bearer ")) {
    token = authHeader.substring(7);
  } else {
    token = authHeader;
  }

  try {
    // Hash token using SHA-256
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

    // Fetch token bypassing tenant RLS context first (so we find its tenantId)
    const tokenRecord = await withBypassRLSTransaction(async (tx) => {
      const records = await tx.select()
        .from(apiTokens)
        .where(and(eq(apiTokens.tokenHash, tokenHash), eq(apiTokens.isActive, true)))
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
    const tenantRecord = await withBypassRLSTransaction(async (tx) => {
      const list = await tx.select()
        .from(tenants)
        .where(eq(tenants.id, tokenRecord.tenantId))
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
      permissions: tokenRecord.permissions as any
    } as any;

    request.tenantTx = async <T>(callback: (tx: any) => Promise<T>): Promise<T> => {
      return await withTenantTransaction(tenantRecord.id, callback);
    };

    // Update last_used_at timestamp in background
    withBypassRLSTransaction(async (tx) => {
      await tx.update(apiTokens).set({ lastUsedAt: new Date() }).where(eq(apiTokens.id, tokenRecord.id));
    }).catch(err => request.log.error({ err }, "Failed to update api token lastUsedAt"));

  } catch (err: any) {
    request.log.error(err);
    return reply.status(500).send({ success: false, error: "Authentication internal error" });
  }
}

// Permissions check helper middleware
export const requireApiPermission = (requiredPermission: string) => {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const userPermissions = (request.user as any)?.permissions;
    if (userPermissions && userPermissions[requiredPermission] === false) {
      return reply.status(403).send({
        success: false,
        error: `Forbidden: API key does not have '${requiredPermission}' permission`
      });
    }
  };
};
