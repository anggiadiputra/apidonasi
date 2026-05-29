import { FastifyRequest, FastifyReply } from "fastify";
import { db, withBypassRLSTransaction } from "../db/index.js";
import { payoutRequests, tenants } from "../db/schema.js";
import { eq } from "drizzle-orm";
import { z } from "zod";

const requestPayoutSchema = z.object({
  amount: z.number().positive(),
  bankName: z.string().min(2),
  bankAccount: z.string().min(5),
  accountName: z.string().min(2)
});

export async function requestPayout(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }

  try {
    const validatedData = requestPayoutSchema.parse(request.body);

    const newPayout = await request.tenantTx(async (tx) => {
      return await tx.insert(payoutRequests).values({
        tenantId: request.tenant!.id,
        amount: validatedData.amount.toString(),
        bankName: validatedData.bankName,
        bankAccount: validatedData.bankAccount,
        accountName: validatedData.accountName,
        status: "pending"
      }).returning();
    });

    return reply.status(201).send({
      success: true,
      message: "Payout request submitted successfully",
      data: newPayout[0]
    });
  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return reply.status(400).send({ success: false, error: "Validation error", details: err.errors });
    }
    request.log.error(err);
    reply.status(500).send({ success: false, error: err.message });
  }
}

export async function getPayouts(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }

  try {
    const payouts = await request.tenantTx(async (tx) => {
      return await tx.select().from(payoutRequests).where(eq(payoutRequests.tenantId, request.tenant!.id));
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

// Super admin endpoint to approve payout (bypassing tenant RLS scope)
export async function approvePayout(request: FastifyRequest, reply: FastifyReply) {
  const { id } = request.params as any;
  const { status } = request.body as any; // approved, rejected, completed

  try {
    const updated = await withBypassRLSTransaction(async (tx) => {
      // Update payout request status first
      const payoutList = await tx.update(payoutRequests)
        .set({
          status,
          processedBy: (request.user as any)?.id,
          updatedAt: new Date()
        })
        .where(eq(payoutRequests.id, id))
        .returning();

      if (payoutList.length === 0) {
        return payoutList;
      }

      const payout = payoutList[0];
      // If approved, deduct amount from tenant escrow balance
      if (status === "approved") {
        // Fetch tenant current escrow balance
        const tenantRecord = await tx.select().from(tenants).where(eq(tenants.id, payout.tenantId)).limit(1);
        if (tenantRecord.length > 0) {
          const currentBalance = parseFloat(tenantRecord[0].escrowBalance as string || "0");
          const newBalance = Math.max(0, currentBalance - parseFloat(payout.amount as string));
          await tx.update(tenants)
            .set({ escrowBalance: newBalance.toString() })
            .where(eq(tenants.id, payout.tenantId));
        }
      }
      return payoutList;
    });

    if (updated.length === 0) {
      return reply.status(404).send({ success: false, error: "Payout request not found" });
    }

    return reply.send({
      success: true,
      message: `Payout marked as ${status}`,
      data: updated[0]
    });
  } catch (err: any) {
    request.log.error(err);
    reply.status(500).send({ success: false, error: err.message });
  }
}
