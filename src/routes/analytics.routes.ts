import { FastifyInstance } from "fastify";
import * as analyticsController from "../controllers/analytics.controller.js";
import { requireAuth } from "./auth.routes.js";

export async function analyticsRoutes(fastify: FastifyInstance) {
  // Public route to view printable receipt
  fastify.get("/receipt/:invoiceId", {
    schema: { tags: ["Analytics & Reporting"], summary: "Get printable HTML donation receipt" }
  }, analyticsController.getReceiptHtml);

  // Protected analytics and export routes
  fastify.get("/utm", {
    preValidation: [requireAuth(["tenant_owner", "staff"])],
    schema: { tags: ["Analytics & Reporting"], summary: "Get UTM-tracked donation analytics data" }
  }, analyticsController.getUtmAnalytics);
  
  fastify.get("/export/donations", {
    preValidation: [requireAuth(["tenant_owner", "staff"])],
    schema: { tags: ["Analytics & Reporting"], summary: "Export successful donations to CSV" }
  }, analyticsController.exportDonationsCsv);
  
  fastify.post("/import/donations", {
    preValidation: [requireAuth(["tenant_owner", "staff"])],
    schema: { tags: ["Analytics & Reporting"], summary: "Bulk-import donations via CSV or JSON" }
  }, analyticsController.importDonations);
  
  fastify.post("/import/contacts", {
    preValidation: [requireAuth(["tenant_owner", "staff"])],
    schema: { tags: ["Analytics & Reporting"], summary: "Bulk-import contacts via CSV or JSON" }
  }, analyticsController.importContacts);
}
