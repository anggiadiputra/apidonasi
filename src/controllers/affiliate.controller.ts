import { FastifyRequest, FastifyReply } from "fastify";
import { db, withBypassRLSTransaction } from "../db/index.js";
import { affiliates, affiliateClicks, affiliateSubmits, affiliatePayouts, campaigns } from "../db/schema.js";
import { eq, and, inArray, sql } from "drizzle-orm";
import { z } from "zod";

// Zod schema for affiliate registration
const registerAffiliateSchema = z.object({
  campaignId: z.string().min(1),
  affCode: z.string().min(3),
  commissionRules: z.object({
    type: z.enum(["fixed", "percent"]),
    value: z.number().or(z.string())
  }).default({ type: "percent", value: 5 })
});

export async function registerAffiliate(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }
  const userId = (request.user as any)?.id;
  if (!userId) {
    return reply.status(401).send({ success: false, error: "Unauthorized" });
  }

  try {
    const body = registerAffiliateSchema.parse(request.body);
    const { campaignId, affCode, commissionRules } = body;

    // Check if campaign exists under tenant context
    const campaignList = await request.tenantTx(async (tx) => {
      return await tx.select()
        .from(campaigns)
        .where(and(eq(campaigns.tenantId, request.tenant!.id), eq(campaigns.campaignId, campaignId)))
        .limit(1);
    });

    if (campaignList.length === 0) {
      return reply.status(404).send({ success: false, error: "Campaign not found" });
    }

    // Check if affCode is already taken globally
    const existingAff = await withBypassRLSTransaction(async (tx) => {
      return await tx.select().from(affiliates).where(eq(affiliates.affCode, affCode)).limit(1);
    });

    if (existingAff.length > 0) {
      return reply.status(400).send({ success: false, error: "Affiliate referral code already exists" });
    }

    // Insert new affiliate record
    const newAff = await request.tenantTx(async (tx) => {
      return await tx.insert(affiliates).values({
        tenantId: request.tenant!.id,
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

  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return reply.status(400).send({ success: false, error: "Validation error", details: err.errors });
    }
    request.log.error(err);
    reply.status(500).send({ success: false, error: err.message });
  }
}

// Zod schema for click tracking
const trackClickSchema = z.object({
  affCode: z.string().min(1),
  campaignId: z.string().optional()
});

export async function trackClick(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }

  try {
    const body = trackClickSchema.parse(request.body);
    const { affCode, campaignId } = body;

    // Look up affiliate code under tenant scope
    const affList = await request.tenantTx(async (tx) => {
      return await tx.select()
        .from(affiliates)
        .where(and(
          eq(affiliates.tenantId, request.tenant!.id),
          eq(affiliates.affCode, affCode)
        ))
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
    if (userAgent.includes("Windows")) os = "Windows";
    else if (userAgent.includes("Macintosh") || userAgent.includes("Mac OS")) os = "macOS";
    else if (userAgent.includes("Linux")) os = "Linux";
    else if (userAgent.includes("Android")) os = "Android";
    else if (userAgent.includes("like Mac")) os = "iOS";

    let browser = "Unknown Browser";
    if (userAgent.includes("Firefox")) browser = "Firefox";
    else if (userAgent.includes("Chrome")) browser = "Chrome";
    else if (userAgent.includes("Safari") && !userAgent.includes("Chrome")) browser = "Safari";
    else if (userAgent.includes("Edge")) browser = "Edge";

    // Insert click record
    const clickRecord = await request.tenantTx(async (tx) => {
      return await tx.insert(affiliateClicks).values({
        tenantId: request.tenant!.id,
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

  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return reply.status(400).send({ success: false, error: "Validation error", details: err.errors });
    }
    request.log.error(err);
    reply.status(500).send({ success: false, error: err.message });
  }
}

// Zod schema for payout requests
const requestPayoutSchema = z.object({
  bankName: z.string().min(2),
  bankNo: z.string().min(5),
  bankAn: z.string().min(2),
  affSubmitIds: z.array(z.number().or(z.string())).min(1)
});

export async function requestPayout(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }
  const userId = (request.user as any)?.id;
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
        id: affiliateSubmits.id,
        nominalCommission: affiliateSubmits.nominalCommission,
        payoutStatus: affiliateSubmits.payoutStatus,
        affuserId: affiliates.userId
      })
      .from(affiliateSubmits)
      .innerJoin(affiliates, eq(affiliateSubmits.affcodeId, affiliates.id))
      .where(and(
        eq(affiliateSubmits.tenantId, request.tenant!.id),
        eq(affiliateSubmits.payoutStatus, "pending"),
        eq(affiliates.userId, userId),
        inArray(affiliateSubmits.id, idsAsBigInt)
      ));

      if (submitsList.length < idsAsBigInt.length) {
        throw new Error("Some selected commissions are invalid, not pending, or do not belong to you");
      }

      // 2. Prevent double requesting
      const activePayouts = await tx.select({
        affSubmitIds: affiliatePayouts.affSubmitIds
      })
      .from(affiliatePayouts)
      .where(and(
        eq(affiliatePayouts.tenantId, request.tenant!.id),
        eq(affiliatePayouts.userId, userId),
        inArray(affiliatePayouts.status, ["pending", "approved"])
      ));

      const alreadyRequestedIds = new Set<string>();
      activePayouts.forEach((p: any) => {
        const ids = p.affSubmitIds;
        if (Array.isArray(ids)) {
          ids.forEach((id: any) => alreadyRequestedIds.add(id.toString()));
        }
      });

      for (const id of idsAsBigInt) {
        if (alreadyRequestedIds.has(id.toString())) {
          throw new Error(`Commission ID ${id.toString()} has already been requested for payout`);
        }
      }

      // Calculate total nominal payout
      let totalPayout = 0;
      submitsList.forEach((sub: any) => {
        totalPayout += parseFloat(sub.nominalCommission || "0");
      });

      if (totalPayout <= 0) {
        throw new Error("Total payout commission must be greater than 0");
      }

      const payoutNumber = "PA-" + Math.random().toString(36).substring(2, 10).toUpperCase();

      // Insert payout request
      const newPayoutList = await tx.insert(affiliatePayouts).values({
        tenantId: request.tenant!.id,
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

  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return reply.status(400).send({ success: false, error: "Validation error", details: err.errors });
    }
    request.log.error(err);
    reply.status(err.message.includes("Commission ID") || err.message.includes("Some selected commissions") || err.message.includes("payout commission") ? 400 : 500).send({ success: false, error: err.message });
  }
}

export async function getPayouts(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }
  const userId = (request.user as any)?.id;
  if (!userId) {
    return reply.status(401).send({ success: false, error: "Unauthorized" });
  }

  try {
    const payouts = await request.tenantTx(async (tx) => {
      return await tx.select()
        .from(affiliatePayouts)
        .where(and(
          eq(affiliatePayouts.tenantId, request.tenant!.id),
          eq(affiliatePayouts.userId, userId)
        ))
        .orderBy(sql`${affiliatePayouts.createdAt} DESC`);
    });

    return reply.send({
      success: true,
      data: payouts
    });
  } catch (err: any) {
    request.log.error(err);
    reply.status(500).send({ success: false, error: err.message });
  }
}

export async function getStats(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }
  const userId = (request.user as any)?.id;
  if (!userId) {
    return reply.status(401).send({ success: false, error: "Unauthorized" });
  }

  try {
    const stats = await request.tenantTx(async (tx) => {
      // Find all affiliate records created by this user
      const userAffiliates = await tx.select({ id: affiliates.id }).from(affiliates).where(and(
        eq(affiliates.tenantId, request.tenant!.id),
        eq(affiliates.userId, userId)
      ));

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

      const affIds = userAffiliates.map((a: any) => a.id);

      // Clicks Count
      const clicksResult = await tx.select({
        count: sql<number>`count(${affiliateClicks.id})::int`
      })
      .from(affiliateClicks)
      .where(inArray(affiliateClicks.affcodeId, affIds));
      const clicksCount = clicksResult[0]?.count || 0;

      // Submits Grouped by payoutStatus
      const submitsList = await tx.select({
        nominalCommission: affiliateSubmits.nominalCommission,
        payoutStatus: affiliateSubmits.payoutStatus
      })
      .from(affiliateSubmits)
      .where(inArray(affiliateSubmits.affcodeId, affIds));

      let pendingCommission = 0;
      let approvedCommission = 0;
      let rejectedCommission = 0;
      let totalCommission = 0;

      submitsList.forEach((sub: any) => {
        const amt = parseFloat(sub.nominalCommission || "0");
        totalCommission += amt;
        if (sub.payoutStatus === "pending") {
          pendingCommission += amt;
        } else if (sub.payoutStatus === "approved") {
          approvedCommission += amt;
        } else if (sub.payoutStatus === "rejected") {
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

  } catch (err: any) {
    request.log.error(err);
    reply.status(500).send({ success: false, error: err.message });
  }
}

export async function getSubmits(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }
  const userId = (request.user as any)?.id;
  if (!userId) {
    return reply.status(401).send({ success: false, error: "Unauthorized" });
  }

  const { status } = request.query as any;

  try {
    const list = await request.tenantTx(async (tx) => {
      const conditions = [
        eq(affiliateSubmits.tenantId, request.tenant!.id),
        eq(affiliates.userId, userId)
      ];
      if (status) {
        conditions.push(eq(affiliateSubmits.payoutStatus, status));
      }
      return await tx.select({
        id: affiliateSubmits.id,
        donationId: affiliateSubmits.donationId,
        campaignId: affiliateSubmits.campaignId,
        affcodeId: affiliateSubmits.affcodeId,
        payoutStatus: affiliateSubmits.payoutStatus,
        nominalCommission: affiliateSubmits.nominalCommission,
        createdAt: affiliateSubmits.createdAt
      })
      .from(affiliateSubmits)
      .innerJoin(affiliates, eq(affiliateSubmits.affcodeId, affiliates.id))
      .where(and(...conditions))
      .orderBy(sql`${affiliateSubmits.createdAt} DESC`);
    });

    return reply.send({
      success: true,
      data: list
    });
  } catch (err: any) {
    request.log.error(err);
    reply.status(500).send({ success: false, error: err.message });
  }
}

// Zod schema for review payout requests
const reviewPayoutSchema = z.object({
  status: z.enum(["approved", "rejected"]),
  adminNote: z.string().optional(),
  image: z.string().optional()
});

export async function reviewPayout(request: FastifyRequest, reply: FastifyReply) {
  const { id } = request.params as any;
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
        .from(affiliatePayouts)
        .where(and(
          eq(affiliatePayouts.tenantId, request.tenant!.id),
          eq(affiliatePayouts.id, bigIntId)
        ))
        .limit(1);

      if (payoutList.length === 0) {
        throw new Error("Payout request not found");
      }

      const payout = payoutList[0];

      if (payout.status !== "pending") {
        throw new Error(`Payout request has already been ${payout.status}`);
      }

      // Update affiliate payout request status
      const updated = await tx.update(affiliatePayouts)
        .set({
          status,
          adminNote: adminNote || null,
          image: image || null,
          updatedAt: new Date()
        })
        .where(eq(affiliatePayouts.id, bigIntId))
        .returning();

      // Get associated submit IDs
      const submitIds = payout.affSubmitIds as string[];
      if (Array.isArray(submitIds) && submitIds.length > 0) {
        const bigIntSubmitIds = submitIds.map(sid => BigInt(sid));
        
        // If approved, update submits payoutStatus to 'approved'
        // If rejected, reset submits payoutStatus to 'pending' so fundraiser can request again
        const targetSubmitStatus = status === "approved" ? "approved" : "pending";
        
        await tx.update(affiliateSubmits)
          .set({
            payoutStatus: targetSubmitStatus,
            updatedAt: new Date()
          })
          .where(inArray(affiliateSubmits.id, bigIntSubmitIds));
      }

      return updated[0];
    });

    return reply.send({
      success: true,
      message: `Affiliate payout request has been ${status}`,
      data: updatedPayout
    });

  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return reply.status(400).send({ success: false, error: "Validation error", details: err.errors });
    }
    request.log.error(err);
    reply.status(err.message.includes("not found") || err.message.includes("already been") ? 400 : 500).send({ success: false, error: err.message });
  }
}
