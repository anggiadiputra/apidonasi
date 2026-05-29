"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.donationRoutes = donationRoutes;
const donationController = __importStar(require("../controllers/donation.controller.js"));
const checkoutController = __importStar(require("../controllers/checkout.controller.js"));
const auth_routes_js_1 = require("./auth.routes.js");
const security_js_1 = require("../middleware/security.js");
async function donationRoutes(fastify) {
    // ----------------------------------------------------------------
    // PUBLIC: Process a new donation checkout
    // ----------------------------------------------------------------
    fastify.post("/checkout", {
        preValidation: [security_js_1.antiSpamLimiter],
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
        preValidation: [(0, auth_routes_js_1.requireAuth)(["tenant_owner", "staff", "admin"])],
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
        preValidation: [(0, auth_routes_js_1.requireAuth)(["tenant_owner", "staff", "admin"])],
        schema: {
            tags: ["Donations & Checkout"],
            summary: "Get donation statistics summary for the tenant dashboard",
        }
    }, donationController.getDonationSummary);
    // ----------------------------------------------------------------
    // PROTECTED: Update donation status (confirm manual payment, etc.)
    // ----------------------------------------------------------------
    fastify.patch("/:invoiceId/status", {
        preValidation: [(0, auth_routes_js_1.requireAuth)(["tenant_owner", "staff", "admin"])],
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
        preValidation: [(0, auth_routes_js_1.requireAuth)(["tenant_owner"])],
        schema: {
            tags: ["Donations & Checkout"],
            summary: "Cancel a pending donation (owner only)",
            description: "Soft-cancels a donation by setting status to failed (2). Cannot cancel already confirmed donations.",
        }
    }, donationController.cancelDonation);
}
