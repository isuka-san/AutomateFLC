import { Queue, QueueEvents } from "bullmq";
import IORedis from "ioredis";
import { env } from "../config.js";
import { logger } from "../lib/logger.js";

export const connection = new IORedis(env.REDIS_URL, {
  maxRetriesPerRequest: null,
  enableReadyCheck: true,
  retryStrategy(times: number) {
    if (times > 10) {
      logger.error(`[redis] Could not connect after ${times} retries. Is Redis running? (docker compose up -d)`);
      return null; // stop retrying
    }
    const delay = Math.min(times * 500, 5000);
    logger.warn(`[redis] Reconnecting in ${delay}ms (attempt ${times})…`);
    return delay;
  },
});

connection.on("connect", () => logger.info("[redis] Connected"));
connection.on("error", (err) => {
  if (err.message.includes("ECONNREFUSED")) {
    // Silenced in retryStrategy; avoid spam
  } else {
    logger.error("[redis]", err.message);
  }
});

export const POST_QUEUE = "social-posts";
export const DM_QUEUE = "social-dms";
export const INBOX_QUEUE = "social-inbox";

export const postQueue = new Queue(POST_QUEUE, { connection });
export const dmQueue = new Queue(DM_QUEUE, { connection });
export const inboxQueue = new Queue(INBOX_QUEUE, { connection });

export const postQueueEvents = new QueueEvents(POST_QUEUE, { connection });

export type PostJobData = { postId: string };
export type DmJobData = { dmId: string };
export type InboxJobData = { accountId: string };
