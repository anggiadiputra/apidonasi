import { FastifyInstance } from "fastify";
import * as campaignController from "../controllers/campaign.controller.js";
import { requireAuth } from "./auth.routes.js";

export async function campaignRoutes(fastify: FastifyInstance) {
  // Public routes (tenant-scoped)
  fastify.get("/detail/:slug", {
    schema: { tags: ["Campaigns"], summary: "Get campaign detail by slug (public)", security: [] }
  }, campaignController.getCampaignDetail);

  // Protected routes (tenant-scoped + requires JWT)
  fastify.get("/", {
    preValidation: [requireAuth()],
    schema: { tags: ["Campaigns"], summary: "List all campaigns for the authenticated tenant" }
  }, campaignController.getCampaigns);

  fastify.post("/", {
    preValidation: [requireAuth(["tenant_owner", "admin"])],
    schema: { tags: ["Campaigns"], summary: "Create a new campaign" }
  }, campaignController.createCampaign);

  fastify.put("/:id", {
    preValidation: [requireAuth(["tenant_owner", "admin"])],
    schema: { tags: ["Campaigns"], summary: "Update an existing campaign" }
  }, campaignController.updateCampaign);

  fastify.delete("/:id", {
    preValidation: [requireAuth(["tenant_owner"])],
    schema: { tags: ["Campaigns"], summary: "Delete a campaign (owner only)" }
  }, campaignController.deleteCampaign);

  fastify.post("/:id/updates", {
    preValidation: [requireAuth(["tenant_owner", "admin"])],
    schema: { tags: ["Campaigns"], summary: "Post a campaign progress update" }
  }, campaignController.addCampaignUpdate);
}

