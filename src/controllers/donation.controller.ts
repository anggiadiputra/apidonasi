import { FastifyRequest, FastifyReply } from "fastify";
import { db } from "../db/index.js";
import { donations, campaigns } from "../db/schema.js";
import { eq, and, desc, like, sql } from "drizzle-orm";

// ----------------------------------------------------------------
// GET /api/v1/donations
// List all donations for the authenticated tenant (paginated, filterable)
// ----------------------------------------------------------------
export async function getDonations(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }

  const query = request.query as any;
  const page = Math.max(1, parseInt(query.page || "1"));
  const limit = Math.min(100, Math.max(1, parseInt(query.limit || "20")));
  const offset = (page - 1) * limit;
  const status = query.status !== undefined ? parseInt(query.status) : undefined;
  const campaignId = query.campaign_id as string | undefined;
  const search = query.search as string | undefined;

  try {
    const results = await request.tenantTx(async (tx) => {
      let q = tx
        .select({
          id: donations.id,
          invoiceId: donations.invoiceId,
          campaignId: donations.campaignId,
          name: donations.name,
          email: donations.email,
          whatsapp: donations.whatsapp,
          nominal: donations.nominal,
          uniqueCode: donations.uniqueCode,
          paymentGateway: donations.paymentGateway,
          paymentMethod: donations.paymentMethod,
          settlementType: donations.settlementType,
          feePlatform: donations.feePlatform,
          feeGateway: donations.feeGateway,
          netAmount: donations.netAmount,
          status: donations.status,
          csId: donations.csId,
          affUserId: donations.affUserId,
          utmData: donations.utmData,
          createdAt: donations.createdAt,
          updatedAt: donations.updatedAt,
        })
        .from(donations)
        .where(
          and(
            eq(donations.tenantId, request.tenant!.id),
            status !== undefined ? eq(donations.status, status) : undefined,
            campaignId ? eq(donations.campaignId, campaignId) : undefined,
            search ? like(donations.name, `%${search}%`) : undefined
          )
        )
        .orderBy(desc(donations.createdAt))
        .limit(limit)
        .offset(offset);

      return await q;
    });

    const totalResult = await request.tenantTx(async (tx) => {
      return await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(donations)
        .where(
          and(
            eq(donations.tenantId, request.tenant!.id),
            status !== undefined ? eq(donations.status, status) : undefined,
            campaignId ? eq(donations.campaignId, campaignId) : undefined,
            search ? like(donations.name, `%${search}%`) : undefined
          )
        );
    });

    const total = totalResult[0]?.count || 0;

    return reply.send({
      success: true,
      data: results,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (err: any) {
    request.log.error(err);
    return reply.status(500).send({ success: false, error: err.message });
  }
}

// ----------------------------------------------------------------
// GET /api/v1/donations/:invoiceId
// Get a single donation by invoice ID (accessible by tenant staff and public donator)
// ----------------------------------------------------------------
export async function getDonationByInvoice(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }

  const { invoiceId } = request.params as { invoiceId: string };

  try {
    const result = await request.tenantTx(async (tx) => {
      return await tx
        .select()
        .from(donations)
        .where(
          and(
            eq(donations.tenantId, request.tenant!.id),
            eq(donations.invoiceId, invoiceId)
          )
        )
        .limit(1);
    });

    if (result.length === 0) {
      return reply.status(404).send({ success: false, error: "Donation not found" });
    }

    return reply.send({ success: true, data: result[0] });
  } catch (err: any) {
    request.log.error(err);
    return reply.status(500).send({ success: false, error: err.message });
  }
}

// ----------------------------------------------------------------
// PATCH /api/v1/donations/:invoiceId/status
// Update donation payment status (e.g., confirm manual bank transfer)
// Status: 0=pending, 1=paid/confirmed, 2=failed/cancelled
// ----------------------------------------------------------------
export async function updateDonationStatus(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }

  const { invoiceId } = request.params as { invoiceId: string };
  const body = request.body as any;
  const { status, note } = body;

  if (![0, 1, 2].includes(status)) {
    return reply.status(400).send({
      success: false,
      error: "Invalid status. Use 0 (pending), 1 (confirmed/paid), 2 (failed/cancelled)",
    });
  }

  try {
    // Check donation exists under this tenant
    const existing = await request.tenantTx(async (tx) => {
      return await tx
        .select()
        .from(donations)
        .where(
          and(
            eq(donations.tenantId, request.tenant!.id),
            eq(donations.invoiceId, invoiceId)
          )
        )
        .limit(1);
    });

    if (existing.length === 0) {
      return reply.status(404).send({ success: false, error: "Donation not found" });
    }

    // Update status
    const updated = await request.tenantTx(async (tx) => {
      return await tx
        .update(donations)
        .set({
          status,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(donations.tenantId, request.tenant!.id),
            eq(donations.invoiceId, invoiceId)
          )
        )
        .returning();
    });

    const statusLabels: Record<number, string> = { 0: "pending", 1: "confirmed", 2: "failed" };

    return reply.send({
      success: true,
      message: `Donation status updated to "${statusLabels[status]}"`,
      data: updated[0],
    });
  } catch (err: any) {
    request.log.error(err);
    return reply.status(500).send({ success: false, error: err.message });
  }
}

// ----------------------------------------------------------------
// DELETE /api/v1/donations/:invoiceId
// Soft-cancel a donation (set status to 2/failed). Owner only.
// ----------------------------------------------------------------
export async function cancelDonation(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }

  const { invoiceId } = request.params as { invoiceId: string };

  try {
    const existing = await request.tenantTx(async (tx) => {
      return await tx
        .select()
        .from(donations)
        .where(
          and(
            eq(donations.tenantId, request.tenant!.id),
            eq(donations.invoiceId, invoiceId)
          )
        )
        .limit(1);
    });

    if (existing.length === 0) {
      return reply.status(404).send({ success: false, error: "Donation not found" });
    }

    if (existing[0].status === 1) {
      return reply.status(400).send({
        success: false,
        error: "Cannot cancel a donation that has already been confirmed/paid",
      });
    }

    await request.tenantTx(async (tx) => {
      return await tx
        .update(donations)
        .set({ status: 2, updatedAt: new Date() })
        .where(
          and(
            eq(donations.tenantId, request.tenant!.id),
            eq(donations.invoiceId, invoiceId)
          )
        );
    });

    return reply.send({ success: true, message: "Donation cancelled successfully" });
  } catch (err: any) {
    request.log.error(err);
    return reply.status(500).send({ success: false, error: err.message });
  }
}

// ----------------------------------------------------------------
// GET /api/v1/donations/summary
// Get total donation stats for the tenant dashboard
// ----------------------------------------------------------------
export async function getDonationSummary(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }

  try {
    const stats = await request.tenantTx(async (tx) => {
      return await tx
        .select({
          totalTransactions: sql<number>`count(*)::int`,
          totalNominal: sql<string>`coalesce(sum(${donations.nominal}::numeric), 0)::text`,
          totalPending: sql<number>`count(*) filter (where ${donations.status} = 0)::int`,
          totalConfirmed: sql<number>`count(*) filter (where ${donations.status} = 1)::int`,
          totalFailed: sql<number>`count(*) filter (where ${donations.status} = 2)::int`,
          totalNetAmount: sql<string>`coalesce(sum(${donations.netAmount}::numeric) filter (where ${donations.status} = 1), 0)::text`,
        })
        .from(donations)
        .where(eq(donations.tenantId, request.tenant!.id));
    });

    return reply.send({ success: true, data: stats[0] });
  } catch (err: any) {
    request.log.error(err);
    return reply.status(500).send({ success: false, error: err.message });
  }
}
