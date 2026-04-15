import { Queue, QueueEvents } from "bullmq";
import IORedis from "ioredis";
import { env } from "../config.js";

export const connection = new IORedis(env.REDIS_URL, {
  maxRetriesPerRequest: null,
  enableReadyCheck: true,
});

export const POST_QUEUE = "social-posts";

export const postQueue = new Queue(POST_QUEUE, { connection });

export const postQueueEvents = new QueueEvents(POST_QUEUE, { connection });

export type PostJobData = {
  postId: string;
};
