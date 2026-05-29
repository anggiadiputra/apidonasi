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
exports.zakatRoutes = zakatRoutes;
const zakatController = __importStar(require("../controllers/zakat.controller.js"));
async function zakatRoutes(fastify) {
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
