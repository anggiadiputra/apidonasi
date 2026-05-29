import { FastifyInstance } from "fastify";
import * as affiliateController from "../controllers/affiliate.controller.js";
import { requireAuth } from "./auth.routes.js";

export async function affiliateRoutes(fastify: FastifyInstance) {
  // Public: track affiliate click
  fastify.post("/click", {
    schema: { tags: ["Affiliate Program"], summary: "Track an affiliate referral click (public)", security: [] }
  }, affiliateController.trackClick);

  // Authenticated affiliate routes
  fastify.post("/register", {
    preValidation: [requireAuth(["fundraiser", "tenant_owner"])],
    schema: { tags: ["Affiliate Program"], summary: "Register as an affiliate fundraiser" }
  }, affiliateController.registerAffiliate);

  fastify.post("/payouts/request", {
    preValidation: [requireAuth(["fundraiser", "tenant_owner"])],
    schema: { tags: ["Affiliate Program"], summary: "Request affiliate payout" }
  }, affiliateController.requestPayout);

  fastify.get("/payouts", {
    preValidation: [requireAuth(["fundraiser", "tenant_owner"])],
    schema: { tags: ["Affiliate Program"], summary: "List own affiliate payout requests" }
  }, affiliateController.getPayouts);

  fastify.get("/submits", {
    preValidation: [requireAuth(["fundraiser", "tenant_owner"])],
    schema: { tags: ["Affiliate Program"], summary: "List donation submissions attributed to this affiliate" }
  }, affiliateController.getSubmits);

  fastify.get("/stats", {
    preValidation: [requireAuth(["fundraiser", "tenant_owner"])],
    schema: { tags: ["Affiliate Program"], summary: "Get affiliate performance statistics" }
  }, affiliateController.getStats);

  // Admin review
  fastify.post("/payouts/:id/review", {
    preValidation: [requireAuth(["super_admin", "tenant_owner", "staff"])],
    schema: { tags: ["Affiliate Program"], summary: "Approve or reject an affiliate payout (admin)" }
  }, affiliateController.reviewPayout);
}

