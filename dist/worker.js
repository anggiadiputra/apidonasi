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
exports.notificationWorker = void 0;
const bullmq_1 = require("bullmq");
const dotenv = __importStar(require("dotenv"));
dotenv.config();
const connection = {
    host: process.env.REDIS_HOST || "127.0.0.1",
    port: parseInt(process.env.REDIS_PORT || "6379"),
};
console.log("Starting BullMQ Worker for notifications...");
exports.notificationWorker = new bullmq_1.Worker("notification-queue", async (job) => {
    console.log(`[Job ${job.id}] Processing notification for invoice: ${job.data.invoice_id}`);
    // Here we would integrate with WhatsApp API (Watzap/Fonte) and Email (Resend)
    // Mocking the process:
    const { name, whatsapp, email, nominal, tenantId } = job.data;
    if (whatsapp) {
        console.log(`[Job ${job.id}] Sending WhatsApp to ${whatsapp} - "Terima kasih ${name} atas donasi Rp${nominal}"`);
    }
    if (email) {
        console.log(`[Job ${job.id}] Sending Email to ${email} - "Terima kasih ${name} atas donasi Rp${nominal}"`);
    }
    // Simulate API delay
    await new Promise((resolve) => setTimeout(resolve, 1000));
    console.log(`[Job ${job.id}] Notification sent successfully`);
}, { connection });
exports.notificationWorker.on('completed', job => {
    console.log(`[Worker] Job ${job.id} has completed!`);
});
exports.notificationWorker.on('failed', (job, err) => {
    console.log(`[Worker] Job ${job?.id} has failed with ${err.message}`);
});
