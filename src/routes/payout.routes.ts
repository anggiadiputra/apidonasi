import { FastifyInstance } from "fastify";
import * as payoutController from "../controllers/payout.controller.js";
import { requireAuth } from "./auth.routes.js";

export async function payoutRoutes(fastify: FastifyInstance) {
  // Tenant owner: request a payout
  fastify.post("/request", {
    preValidation: [requireAuth(["tenant_owner"])],
    schema: { tags: ["Payouts & Disbursements"], summary: "Request a donation payout to bank account" }
  }, payoutController.requestPayout);

  // Tenant owner: view own payout history
  fastify.get("/", {
    preValidation: [requireAuth(["tenant_owner"])],
    schema: { tags: ["Payouts & Disbursements"], summary: "List payout requests for the tenant" }
  }, payoutController.getPayouts);

  // Super admin: approve payout
  fastify.post("/:id/approve", {
    preValidation: [requireAuth(["super_admin"])],
    schema: { tags: ["Payouts & Disbursements"], summary: "Approve or reject a payout request (super admin)" }
  }, payoutController.approvePayout);
}

