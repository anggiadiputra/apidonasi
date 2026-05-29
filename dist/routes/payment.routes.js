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
exports.paymentRoutes = paymentRoutes;
const paymentController = __importStar(require("../controllers/payment.controller.js"));
const auth_routes_js_1 = require("./auth.routes.js");
async function paymentRoutes(fastify) {
    // Protected: configure payment gateway
    fastify.post("/config", {
        preValidation: [(0, auth_routes_js_1.requireAuth)(["tenant_owner"])],
        schema: { tags: ["Payments & Webhooks"], summary: "Save payment gateway configuration (Midtrans / Moota)" }
    }, paymentController.savePaymentConfig);
    fastify.get("/config/:provider", {
        preValidation: [(0, auth_routes_js_1.requireAuth)(["tenant_owner"])],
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
