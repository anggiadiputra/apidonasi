import { FastifyRequest, FastifyReply } from "fastify";
import { db, withBypassRLSTransaction } from "../db/index.js";
import { tenants, kycDetails, auditLogs } from "../db/schema.js";
import { eq } from "drizzle-orm";

export async function submitKyc(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }

  const {
    u_nama_lengkap,
    u_email,
    u_whatsapp,
    u_jabatan,
    u_nama_ketua,
    u_alamat_lengkap,
    u_ktp,
    u_ktp_selfie,
    u_legalitas
  } = request.body as any;

  try {
    const kycRecord = await request.tenantTx(async (tx) => {
      const inserted = await tx.insert(kycDetails).values({
        tenantId: request.tenant!.id,
        userId: (request.user as any)?.id,
        uNamaLengkap: u_nama_lengkap,
        uEmail: u_email,
        uWhatsapp: u_whatsapp,
        uJabatan: u_jabatan,
        uNamaKetua: u_nama_ketua,
        uAlamatLengkap: u_alamat_lengkap,
        uKtp: u_ktp,
        uKtpSelfie: u_ktp_selfie,
        uLegalitas: u_legalitas,
        reviewStatus: "pending"
      }).returning();
      
      await tx.insert(auditLogs).values({
        tenantId: request.tenant!.id,
        userId: (request.user as any)?.id,
        action: "kyc_submitted",
        details: JSON.stringify({ u_nama_lengkap, u_email }),
        ipAddress: request.ip
      });
      
      return inserted[0];
    });

    return reply.status(201).send({
      success: true,
      message: "KYC document submitted successfully. Waiting for review.",
      data: kycRecord
    });
  } catch (err: any) {
    request.log.error(err);
    reply.status(500).send({ success: false, error: err.message });
  }
}

export async function reviewKyc(request: FastifyRequest, reply: FastifyReply) {
  const { kycId, status, notes } = request.body as any; // status: 'approved' | 'rejected'

  if (status !== 'approved' && status !== 'rejected') {
    return reply.status(400).send({ success: false, error: "Invalid status. Must be approved or rejected." });
  }

  try {
    // KYC review is a Super Admin action that spans across tenants.
    // We wrap it in a bypass RLS transaction so the global update succeeds.
    const updatedKyc = await withBypassRLSTransaction(async (tx) => {
      const updated = await tx.update(kycDetails)
        .set({
          reviewStatus: status,
          reviewNote: notes,
          reviewedBy: (request.user as any)?.id,
          reviewedAt: new Date(),
          updatedAt: new Date()
        })
        .where(eq(kycDetails.id, BigInt(kycId)))
        .returning();

      if (updated.length === 0) {
        return updated;
      }

      if (status === 'approved') {
        await tx.update(tenants)
          .set({ status: 'active', updatedAt: new Date() })
          .where(eq(tenants.id, updated[0].tenantId));
      }

      await tx.insert(auditLogs).values({
        tenantId: updated[0].tenantId,
        userId: (request.user as any)?.id,
        action: `kyc_${status}`,
        details: JSON.stringify({ kycId, notes }),
        ipAddress: request.ip
      });

      return updated;
    });

    if (updatedKyc.length === 0) {
      return reply.status(404).send({ success: false, error: "KYC record not found" });
    }

    return reply.send({
      success: true,
      message: `KYC has been ${status}`,
      data: updatedKyc[0]
    });
  } catch (err: any) {
    request.log.error(err);
    reply.status(500).send({ success: false, error: err.message });
  }
}
