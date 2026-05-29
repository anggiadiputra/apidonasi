import { FastifyInstance } from "fastify";
import * as securityController from "../controllers/security.controller.js";
import { requireAuth } from "./auth.routes.js";

export async function securityRoutes(fastify: FastifyInstance) {
  // Blocklist Management (tenant_owner, staff)
  fastify.post("/blocklist", {
    preValidation: [requireAuth(["tenant_owner", "staff"])],
    schema: { tags: ["Security & Anti-Spam"], summary: "Add IP or WhatsApp to blocklist" }
  }, securityController.addBlocklist);
  
  fastify.get("/blocklist", {
    preValidation: [requireAuth(["tenant_owner", "staff"])],
    schema: { tags: ["Security & Anti-Spam"], summary: "List blocked IPs or WhatsApp numbers" }
  }, securityController.getBlocklists);
  
  fastify.delete("/blocklist/:id", {
    preValidation: [requireAuth(["tenant_owner", "staff"])],
    schema: { tags: ["Security & Anti-Spam"], summary: "Delete a blocklist entry" }
  }, securityController.deleteBlocklist);

  // API Token Management (only tenant_owner can manage raw developer keys)
  fastify.post("/tokens", {
    preValidation: [requireAuth(["tenant_owner"])],
    schema: { tags: ["Security & Anti-Spam"], summary: "Generate third-party developer API Token" }
  }, securityController.generateToken);
  
  fastify.get("/tokens", {
    preValidation: [requireAuth(["tenant_owner"])],
    schema: { tags: ["Security & Anti-Spam"], summary: "List developer API Tokens" }
  }, securityController.getTokens);
  
  fastify.delete("/tokens/:id", {
    preValidation: [requireAuth(["tenant_owner"])],
    schema: { tags: ["Security & Anti-Spam"], summary: "Revoke developer API Token" }
  }, securityController.deleteToken);
}
