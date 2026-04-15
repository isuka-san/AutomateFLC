import { Queue, QueueEvents } from "bullmq";
import IORedis from "ioredis";
import { env } from "../config.js";

export const connection = new IORedis(env.REDIS_URL, {
  maxRetriesPerRequest: null,
  enableReadyCheck: true,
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
