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
exports.payoutRoutes = payoutRoutes;
const payoutController = __importStar(require("../controllers/payout.controller.js"));
const auth_routes_js_1 = require("./auth.routes.js");
async function payoutRoutes(fastify) {
    // Tenant owner: request a payout
    fastify.post("/request", {
        preValidation: [(0, auth_routes_js_1.requireAuth)(["tenant_owner"])],
        schema: { tags: ["Payouts & Disbursements"], summary: "Request a donation payout to bank account" }
    }, payoutController.requestPayout);
    // Tenant owner: view own payout history
    fastify.get("/", {
        preValidation: [(0, auth_routes_js_1.requireAuth)(["tenant_owner"])],
        schema: { tags: ["Payouts & Disbursements"], summary: "List payout requests for the tenant" }
    }, payoutController.getPayouts);
    // Super admin: approve payout
    fastify.post("/:id/approve", {
        preValidation: [(0, auth_routes_js_1.requireAuth)(["super_admin"])],
        schema: { tags: ["Payouts & Disbursements"], summary: "Approve or reject a payout request (super admin)" }
    }, payoutController.approvePayout);
}
