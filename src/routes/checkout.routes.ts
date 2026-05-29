import { FastifyInstance } from "fastify";
import * as checkoutController from "../controllers/checkout.controller.js";
import { antiSpamLimiter } from "../middleware/security.js";

export async function checkoutRoutes(fastify: FastifyInstance) {
  // Public route: donors submit their donation
  fastify.post("/", {
    preValidation: [antiSpamLimiter],
    schema: {
      tags: ["Donations & Checkout"],
      summary: "Process a donation checkout (public, rate-limited)",
      security: []
    }
  }, checkoutController.processCheckout);
}

