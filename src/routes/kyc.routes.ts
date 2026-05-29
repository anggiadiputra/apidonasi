import { FastifyInstance } from "fastify";
import * as kycController from "../controllers/kyc.controller.js";
import { requireAuth } from "./auth.routes.js";

export async function kycRoutes(fastify: FastifyInstance) {
  // Tenant owner submits KYC documents
  fastify.post("/submit", {
    preValidation: [requireAuth(["tenant_owner"])],
    schema: { tags: ["KYC & Verification"], summary: "Submit KYC documents for tenant verification" }
  }, kycController.submitKyc);

  // Super admin reviews and approves / rejects KYC
  fastify.post("/review", {
    preValidation: [requireAuth(["super_admin"])],
    schema: { tags: ["KYC & Verification"], summary: "Review and approve or reject a KYC submission (super admin)" }
  }, kycController.reviewKyc);
}

