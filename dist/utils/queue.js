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
exports.notificationWorker = exports.notificationQueue = void 0;
const bullmq_1 = require("bullmq");
const notification_js_1 = require("./notification.js");
const dotenv = __importStar(require("dotenv"));
dotenv.config();
const useRedis = !!process.env.REDIS_HOST;
let notificationQueue;
let notificationWorker;
if (useRedis) {
    const connection = {
        host: process.env.REDIS_HOST || '127.0.0.1',
        port: Number(process.env.REDIS_PORT || 6379),
    };
    exports.notificationQueue = notificationQueue = new bullmq_1.Queue('notifications', { connection });
    exports.notificationWorker = notificationWorker = new bullmq_1.Worker('notifications', async (job) => {
        switch (job.name) {
            case 'whatsapp':
                await (0, notification_js_1.sendWhatsApp)(job.data);
                break;
            case 'telegram':
                await (0, notification_js_1.sendTelegram)(job.data);
                break;
            case 'email':
                await (0, notification_js_1.sendEmail)(job.data);
                break;
            default:
                console.warn('Unknown notification type:', job.name);
        }
    }, { connection });
    // Graceful shutdown handling
    process.on('SIGINT', async () => {
        if (notificationWorker)
            await notificationWorker.close();
        if (notificationQueue)
            await notificationQueue.close();
        process.exit(0);
    });
}
else {
    console.log("Redis not configured. Running notifications in synchronous/fallback mode.");
    // Mock Queue
    exports.notificationQueue = notificationQueue = {
        add: async (name, data) => {
            console.log(`[Queue Mock] Direct notification dispatch for: ${name}`);
            try {
                switch (name) {
                    case 'whatsapp':
                        await (0, notification_js_1.sendWhatsApp)(data);
                        break;
                    case 'telegram':
                        await (0, notification_js_1.sendTelegram)(data);
                        break;
                    case 'email':
                        await (0, notification_js_1.sendEmail)(data);
                        break;
                    default:
                        console.warn('Unknown notification type:', name);
                }
            }
            catch (err) {
                console.error(`Failed to send direct notification: ${name}`, err);
            }
        },
        close: async () => { }
    };
}
