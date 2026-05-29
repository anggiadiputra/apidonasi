import { FastifyInstance } from "fastify";
import * as donationController from "../controllers/donation.controller.js";
import * as checkoutController from "../controllers/checkout.controller.js";
import { requireAuth } from "./auth.routes.js";
import { antiSpamLimiter } from "../middleware/security.js";

export async function donationRoutes(fastify: FastifyInstance) {
  // ----------------------------------------------------------------
  // PUBLIC: Process a new donation checkout
  // ----------------------------------------------------------------
  fastify.post("/checkout", {
    preValidation: [antiSpamLimiter],
    schema: {
      tags: ["Donations & Checkout"],
      summary: "Submit a new donation checkout (public, rate-limited)",
      description: "Creates a donation record, assigns CS Rotator, handles referral tracking, applies unique code for manual bank transfer, and returns payment instructions.",
      security: [],
    }
  }, checkoutController.processCheckout);

  // ----------------------------------------------------------------
  // PUBLIC: Get single donation by invoice ID (for donors to track payment)
  // ----------------------------------------------------------------
  fastify.get("/invoice/:invoiceId", {
    schema: {
      tags: ["Donations & Checkout"],
      summary: "Get donation details by invoice ID (public tracker)",
      description: "Returns donation status, amount, and payment info. Used by donors to check their payment status on the confirmation page.",
      security: [],
    }
  }, donationController.getDonationByInvoice);

  // ----------------------------------------------------------------
  // PROTECTED: List all donations (tenant staff / owner)
  // ----------------------------------------------------------------
  fastify.get("/", {
    preValidation: [requireAuth(["tenant_owner", "staff", "admin"])],
    schema: {
      tags: ["Donations & Checkout"],
      summary: "List all donations for the tenant (paginated)",
      description: "Supports query params: `page`, `limit`, `status` (0=pending, 1=confirmed, 2=failed), `campaign_id`, `search` (donor name).",
    }
  }, donationController.getDonations);

  // ----------------------------------------------------------------
  // PROTECTED: Donation summary / dashboard stats
  // ----------------------------------------------------------------
  fastify.get("/summary", {
    preValidation: [requireAuth(["tenant_owner", "staff", "admin"])],
    schema: {
      tags: ["Donations & Checkout"],
      summary: "Get donation statistics summary for the tenant dashboard",
    }
  }, donationController.getDonationSummary);

  // ----------------------------------------------------------------
  // PROTECTED: Update donation status (confirm manual payment, etc.)
  // ----------------------------------------------------------------
  fastify.patch("/:invoiceId/status", {
    preValidation: [requireAuth(["tenant_owner", "staff", "admin"])],
    schema: {
      tags: ["Donations & Checkout"],
      summary: "Update donation payment status",
      description: "Set status: `0` = pending, `1` = confirmed/paid, `2` = failed/cancelled. Used for manual payment confirmation (e.g., bank transfer via Moota).",
    }
  }, donationController.updateDonationStatus);

  // ----------------------------------------------------------------
  // PROTECTED: Cancel a donation (owner only)
  // ----------------------------------------------------------------
  fastify.delete("/:invoiceId", {
    preValidation: [requireAuth(["tenant_owner"])],
    schema: {
      tags: ["Donations & Checkout"],
      summary: "Cancel a pending donation (owner only)",
      description: "Soft-cancels a donation by setting status to failed (2). Cannot cancel already confirmed donations.",
    }
  }, donationController.cancelDonation);
}
