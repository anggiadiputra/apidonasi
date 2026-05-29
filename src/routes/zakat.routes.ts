import { FastifyInstance } from "fastify";
import * as zakatController from "../controllers/zakat.controller.js";

export async function zakatRoutes(fastify: FastifyInstance) {
  // All zakat calculators are public (no auth needed)
  fastify.post("/penghasilan", {
    schema: { tags: ["Zakat Calculator"], summary: "Calculate Zakat Penghasilan (income zakat)", security: [] }
  }, zakatController.calculateZakatPenghasilan);

  fastify.post("/maal", {
    schema: { tags: ["Zakat Calculator"], summary: "Calculate Zakat Maal (wealth zakat)", security: [] }
  }, zakatController.calculateZakatMaal);

  fastify.post("/fitrah", {
    schema: { tags: ["Zakat Calculator"], summary: "Calculate Zakat Fitrah (fitrah zakat)", security: [] }
  }, zakatController.calculateZakatFitrah);

  fastify.post("/pertanian", {
    schema: { tags: ["Zakat Calculator"], summary: "Calculate Zakat Pertanian (agricultural zakat)", security: [] }
  }, zakatController.calculateZakatPertanian);
}

