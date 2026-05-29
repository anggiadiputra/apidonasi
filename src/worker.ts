import { Worker, Job } from "bullmq";
import * as dotenv from "dotenv";

dotenv.config();

const connection = {
  host: process.env.REDIS_HOST || "127.0.0.1",
  port: parseInt(process.env.REDIS_PORT || "6379"),
};

console.log("Starting BullMQ Worker for notifications...");

export const notificationWorker = new Worker("notification-queue", async (job: Job) => {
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

notificationWorker.on('completed', job => {
  console.log(`[Worker] Job ${job.id} has completed!`);
});

notificationWorker.on('failed', (job, err) => {
  console.log(`[Worker] Job ${job?.id} has failed with ${err.message}`);
});
