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
exports.campaignRoutes = campaignRoutes;
const campaignController = __importStar(require("../controllers/campaign.controller.js"));
const auth_routes_js_1 = require("./auth.routes.js");
async function campaignRoutes(fastify) {
    // Public routes (tenant-scoped)
    fastify.get("/detail/:slug", {
        schema: { tags: ["Campaigns"], summary: "Get campaign detail by slug (public)", security: [] }
    }, campaignController.getCampaignDetail);
    // Protected routes (tenant-scoped + requires JWT)
    fastify.get("/", {
        preValidation: [(0, auth_routes_js_1.requireAuth)()],
        schema: { tags: ["Campaigns"], summary: "List all campaigns for the authenticated tenant" }
    }, campaignController.getCampaigns);
    fastify.post("/", {
        preValidation: [(0, auth_routes_js_1.requireAuth)(["tenant_owner", "admin"])],
        schema: { tags: ["Campaigns"], summary: "Create a new campaign" }
    }, campaignController.createCampaign);
    fastify.put("/:id", {
        preValidation: [(0, auth_routes_js_1.requireAuth)(["tenant_owner", "admin"])],
        schema: { tags: ["Campaigns"], summary: "Update an existing campaign" }
    }, campaignController.updateCampaign);
    fastify.delete("/:id", {
        preValidation: [(0, auth_routes_js_1.requireAuth)(["tenant_owner"])],
        schema: { tags: ["Campaigns"], summary: "Delete a campaign (owner only)" }
    }, campaignController.deleteCampaign);
    fastify.post("/:id/updates", {
        preValidation: [(0, auth_routes_js_1.requireAuth)(["tenant_owner", "admin"])],
        schema: { tags: ["Campaigns"], summary: "Post a campaign progress update" }
    }, campaignController.addCampaignUpdate);
}
