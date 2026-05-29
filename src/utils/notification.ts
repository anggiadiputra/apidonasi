// Using native fetch (Node 18+)
import nodemailer from 'nodemailer';
import * as dotenv from 'dotenv';

dotenv.config();

/**
 * Send WhatsApp message via configured provider (Starsender, Fonnte, etc.)
 * Payload should contain `whatsapp` number and `message` string.
 */
export async function sendWhatsApp({ whatsapp, message }: { whatsapp: string; message: string }) {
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
  } catch (err) {
    console.error('Failed to send WhatsApp notification', err);
  }
}

/**
 * Send Telegram message via Bot API.
 * Payload should contain `chatId` (group/channel) and `message`.
 */
export async function sendTelegram({ chatId, message }: { chatId: string; message: string }) {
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
  } catch (err) {
    console.error('Failed to send Telegram notification', err);
  }
}

/**
 * Send Email using Nodemailer.
 * Payload should contain `to`, `subject`, `html`.
 */
export async function sendEmail({ to, subject, html }: { to: string; subject: string; html: string }) {
  const transporter = nodemailer.createTransport({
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
  } catch (err) {
    console.error('Failed to send email notification', err);
  }
}
