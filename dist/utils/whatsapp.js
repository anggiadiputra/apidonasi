"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendWhatsApp = sendWhatsApp;
const node_fetch_1 = __importDefault(require("node-fetch"));
/**
 * Send a WhatsApp message using configured provider.
 * Supports Starsender and Fonnte. The provider is selected via the
 * environment variable `WHATSAPP_PROVIDER` (values: 'starsender', 'fonnte').
 * Required env vars for each provider are documented below.
 */
async function sendWhatsApp(to, message) {
    const provider = process.env.WHATSAPP_PROVIDER?.toLowerCase();
    if (!provider) {
        throw new Error('WHATSAPP_PROVIDER is not set');
    }
    if (provider === 'starsender') {
        const apiKey = process.env.STARSENDER_API_KEY;
        if (!apiKey)
            throw new Error('STARSENDER_API_KEY missing');
        const url = 'https://starsender.com/api/v1/message/whatsapp';
        const body = {
            to,
            message,
        };
        const res = await (0, node_fetch_1.default)(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify(body),
        });
        if (!res.ok) {
            const txt = await res.text();
            throw new Error(`Starsender error ${res.status}: ${txt}`);
        }
        return;
    }
    if (provider === 'fonnte') {
        const token = process.env.FONNTE_TOKEN;
        if (!token)
            throw new Error('FONNTE_TOKEN missing');
        const url = 'https://api.fonnte.com/whatsapp';
        const body = {
            target: to,
            message,
            // you can add optional schedule, media etc.
        };
        const res = await (0, node_fetch_1.default)(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(body),
        });
        if (!res.ok) {
            const txt = await res.text();
            throw new Error(`Fonnte error ${res.status}: ${txt}`);
        }
        return;
    }
    throw new Error(`Unsupported WHATSAPP_PROVIDER: ${provider}`);
}
