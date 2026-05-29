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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendWhatsApp = sendWhatsApp;
exports.sendTelegram = sendTelegram;
exports.sendEmail = sendEmail;
// Using native fetch (Node 18+)
const nodemailer_1 = __importDefault(require("nodemailer"));
const dotenv = __importStar(require("dotenv"));
dotenv.config();
/**
 * Send WhatsApp message via configured provider (Starsender, Fonnte, etc.)
 * Payload should contain `whatsapp` number and `message` string.
 */
async function sendWhatsApp({ whatsapp, message }) {
    const providerUrl = process.env.WHATSAPP_PROVIDER_URL;
    if (!providerUrl) {
        console.warn('WhatsApp provider URL not configured, skipping send');
        return;
    }
    try {
        await fetch(providerUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ to: whatsapp, message }),
        });
    }
    catch (err) {
        console.error('Failed to send WhatsApp notification', err);
    }
}
/**
 * Send Telegram message via Bot API.
 * Payload should contain `chatId` (group/channel) and `message`.
 */
async function sendTelegram({ chatId, message }) {
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    if (!botToken) {
        console.warn('Telegram bot token not configured, skipping send');
        return;
    }
    const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
    try {
        await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: chatId, text: message, parse_mode: 'HTML' }),
        });
    }
    catch (err) {
        console.error('Failed to send Telegram notification', err);
    }
}
/**
 * Send Email using Nodemailer.
 * Payload should contain `to`, `subject`, `html`.
 */
async function sendEmail({ to, subject, html }) {
    const transporter = nodemailer_1.default.createTransport({
        host: process.env.EMAIL_SMTP_HOST,
        port: Number(process.env.EMAIL_SMTP_PORT || 587),
        secure: process.env.EMAIL_SMTP_SECURE === 'true',
        auth: {
            user: process.env.EMAIL_SMTP_USER,
            pass: process.env.EMAIL_SMTP_PASS,
        },
    });
    try {
        await transporter.sendMail({
            from: process.env.EMAIL_FROM || 'no-reply@saasdonasi.id',
            to,
            subject,
            html,
        });
    }
    catch (err) {
        console.error('Failed to send email notification', err);
    }
}
