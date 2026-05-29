import { Queue, Worker, Job } from 'bullmq';
import { sendWhatsApp, sendTelegram, sendEmail } from './notification.js';
import * as dotenv from 'dotenv';
dotenv.config();

const useRedis = !!process.env.REDIS_HOST;

let notificationQueue: any;
let notificationWorker: any;

if (useRedis) {
  const connection = {
    host: process.env.REDIS_HOST || '127.0.0.1',
    port: Number(process.env.REDIS_PORT || 6379),
  };

  notificationQueue = new Queue('notifications', { connection });

  notificationWorker = new Worker('notifications', async (job: Job) => {
    switch (job.name) {
      case 'whatsapp':
        await sendWhatsApp(job.data);
        break;
      case 'telegram':
        await sendTelegram(job.data);
        break;
      case 'email':
        await sendEmail(job.data);
        break;
      default:
        console.warn('Unknown notification type:', job.name);
    }
  }, { connection });

  // Graceful shutdown handling
  process.on('SIGINT', async () => {
    if (notificationWorker) await notificationWorker.close();
    if (notificationQueue) await notificationQueue.close();
    process.exit(0);
  });
} else {
  console.log("Redis not configured. Running notifications in synchronous/fallback mode.");
  
  // Mock Queue
  notificationQueue = {
    add: async (name: string, data: any) => {
      console.log(`[Queue Mock] Direct notification dispatch for: ${name}`);
      try {
        switch (name) {
          case 'whatsapp':
            await sendWhatsApp(data);
            break;
          case 'telegram':
            await sendTelegram(data);
            break;
          case 'email':
            await sendEmail(data);
            break;
          default:
            console.warn('Unknown notification type:', name);
        }
      } catch (err) {
        console.error(`Failed to send direct notification: ${name}`, err);
      }
    },
    close: async () => {}
  };
}

export { notificationQueue, notificationWorker };

