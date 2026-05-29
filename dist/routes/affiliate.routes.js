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
exports.affiliateRoutes = affiliateRoutes;
const affiliateController = __importStar(require("../controllers/affiliate.controller.js"));
const auth_routes_js_1 = require("./auth.routes.js");
async function affiliateRoutes(fastify) {
    // Public: track affiliate click
    fastify.post("/click", {
        schema: { tags: ["Affiliate Program"], summary: "Track an affiliate referral click (public)", security: [] }
    }, affiliateController.trackClick);
    // Authenticated affiliate routes
    fastify.post("/register", {
        preValidation: [(0, auth_routes_js_1.requireAuth)(["fundraiser", "tenant_owner"])],
        schema: { tags: ["Affiliate Program"], summary: "Register as an affiliate fundraiser" }
    }, affiliateController.registerAffiliate);
    fastify.post("/payouts/request", {
        preValidation: [(0, auth_routes_js_1.requireAuth)(["fundraiser", "tenant_owner"])],
        schema: { tags: ["Affiliate Program"], summary: "Request affiliate payout" }
    }, affiliateController.requestPayout);
    fastify.get("/payouts", {
        preValidation: [(0, auth_routes_js_1.requireAuth)(["fundraiser", "tenant_owner"])],
        schema: { tags: ["Affiliate Program"], summary: "List own affiliate payout requests" }
    }, affiliateController.getPayouts);
    fastify.get("/submits", {
        preValidation: [(0, auth_routes_js_1.requireAuth)(["fundraiser", "tenant_owner"])],
        schema: { tags: ["Affiliate Program"], summary: "List donation submissions attributed to this affiliate" }
    }, affiliateController.getSubmits);
    fastify.get("/stats", {
        preValidation: [(0, auth_routes_js_1.requireAuth)(["fundraiser", "tenant_owner"])],
        schema: { tags: ["Affiliate Program"], summary: "Get affiliate performance statistics" }
    }, affiliateController.getStats);
    // Admin review
    fastify.post("/payouts/:id/review", {
        preValidation: [(0, auth_routes_js_1.requireAuth)(["super_admin", "tenant_owner", "staff"])],
        schema: { tags: ["Affiliate Program"], summary: "Approve or reject an affiliate payout (admin)" }
    }, affiliateController.reviewPayout);
}
