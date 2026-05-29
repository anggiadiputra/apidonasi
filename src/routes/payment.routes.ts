import { FastifyInstance } from "fastify";
import * as paymentController from "../controllers/payment.controller.js";
import { requireAuth } from "./auth.routes.js";

export async function paymentRoutes(fastify: FastifyInstance) {
  // Protected: configure payment gateway
  fastify.post("/config", {
    preValidation: [requireAuth(["tenant_owner"])],
    schema: { tags: ["Payments & Webhooks"], summary: "Save payment gateway configuration (Midtrans / Moota)" }
  }, paymentController.savePaymentConfig);

  fastify.get("/config/:provider", {
    preValidation: [requireAuth(["tenant_owner"])],
    schema: { tags: ["Payments & Webhooks"], summary: "Get payment config for a specific provider" }
  }, paymentController.getPaymentConfig);

  // Public webhooks (called by payment provider)
  fastify.post("/webhook", {
    schema: { tags: ["Payments & Webhooks"], summary: "Midtrans payment webhook callback", security: [] }
  }, paymentController.paymentWebhook);

  fastify.post("/moota/webhook", {
    schema: { tags: ["Payments & Webhooks"], summary: "Moota bank transfer webhook callback", security: [] }
  }, paymentController.mootaWebhook);
}

