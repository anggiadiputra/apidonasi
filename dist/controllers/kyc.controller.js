"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.submitKyc = submitKyc;
exports.reviewKyc = reviewKyc;
const index_js_1 = require("../db/index.js");
const schema_js_1 = require("../db/schema.js");
const drizzle_orm_1 = require("drizzle-orm");
async function submitKyc(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    const { u_nama_lengkap, u_email, u_whatsapp, u_jabatan, u_nama_ketua, u_alamat_lengkap, u_ktp, u_ktp_selfie, u_legalitas } = request.body;
    try {
        const kycRecord = await request.tenantTx(async (tx) => {
            const inserted = await tx.insert(schema_js_1.kycDetails).values({
                tenantId: request.tenant.id,
                userId: request.user?.id,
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
            await tx.insert(schema_js_1.auditLogs).values({
                tenantId: request.tenant.id,
                userId: request.user?.id,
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
    }
    catch (err) {
        request.log.error(err);
        reply.status(500).send({ success: false, error: err.message });
    }
}
async function reviewKyc(request, reply) {
    const { kycId, status, notes } = request.body; // status: 'approved' | 'rejected'
    if (status !== 'approved' && status !== 'rejected') {
        return reply.status(400).send({ success: false, error: "Invalid status. Must be approved or rejected." });
    }
    try {
        // KYC review is a Super Admin action that spans across tenants.
        // We wrap it in a bypass RLS transaction so the global update succeeds.
        const updatedKyc = await (0, index_js_1.withBypassRLSTransaction)(async (tx) => {
            const updated = await tx.update(schema_js_1.kycDetails)
                .set({
                reviewStatus: status,
                reviewNote: notes,
                reviewedBy: request.user?.id,
                reviewedAt: new Date(),
                updatedAt: new Date()
            })
                .where((0, drizzle_orm_1.eq)(schema_js_1.kycDetails.id, BigInt(kycId)))
                .returning();
            if (updated.length === 0) {
                return updated;
            }
            if (status === 'approved') {
                await tx.update(schema_js_1.tenants)
                    .set({ status: 'active', updatedAt: new Date() })
                    .where((0, drizzle_orm_1.eq)(schema_js_1.tenants.id, updated[0].tenantId));
            }
            await tx.insert(schema_js_1.auditLogs).values({
                tenantId: updated[0].tenantId,
                userId: request.user?.id,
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
    }
    catch (err) {
        request.log.error(err);
        reply.status(500).send({ success: false, error: err.message });
    }
}
