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
exports.securityRoutes = securityRoutes;
const securityController = __importStar(require("../controllers/security.controller.js"));
const auth_routes_js_1 = require("./auth.routes.js");
async function securityRoutes(fastify) {
    // Blocklist Management (tenant_owner, staff)
    fastify.post("/blocklist", {
        preValidation: [(0, auth_routes_js_1.requireAuth)(["tenant_owner", "staff"])],
        schema: { tags: ["Security & Anti-Spam"], summary: "Add IP or WhatsApp to blocklist" }
    }, securityController.addBlocklist);
    fastify.get("/blocklist", {
        preValidation: [(0, auth_routes_js_1.requireAuth)(["tenant_owner", "staff"])],
        schema: { tags: ["Security & Anti-Spam"], summary: "List blocked IPs or WhatsApp numbers" }
    }, securityController.getBlocklists);
    fastify.delete("/blocklist/:id", {
        preValidation: [(0, auth_routes_js_1.requireAuth)(["tenant_owner", "staff"])],
        schema: { tags: ["Security & Anti-Spam"], summary: "Delete a blocklist entry" }
    }, securityController.deleteBlocklist);
    // API Token Management (only tenant_owner can manage raw developer keys)
    fastify.post("/tokens", {
        preValidation: [(0, auth_routes_js_1.requireAuth)(["tenant_owner"])],
        schema: { tags: ["Security & Anti-Spam"], summary: "Generate third-party developer API Token" }
    }, securityController.generateToken);
    fastify.get("/tokens", {
        preValidation: [(0, auth_routes_js_1.requireAuth)(["tenant_owner"])],
        schema: { tags: ["Security & Anti-Spam"], summary: "List developer API Tokens" }
    }, securityController.getTokens);
    fastify.delete("/tokens/:id", {
        preValidation: [(0, auth_routes_js_1.requireAuth)(["tenant_owner"])],
        schema: { tags: ["Security & Anti-Spam"], summary: "Revoke developer API Token" }
    }, securityController.deleteToken);
}
