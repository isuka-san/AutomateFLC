import { Worker } from "bullmq";
import { connection, POST_QUEUE, type PostJobData } from "./queue/index.js";
import { prisma } from "./db.js";
import { loadAccountSession, markAccountError } from "./services/account.service.js";
import { getPlatform } from "./platforms/registry.js";
import { logger } from "./lib/logger.js";

async function processPost(postId: string) {
  const post = await prisma.post.findUnique({
    where: { id: postId },
    include: { items: { orderBy: { order: "asc" } }, account: true },
  });
  if (!post) throw new Error(`Post ${postId} not found`);
  if (post.status === "CANCELED") {
    logger.info(`[worker] Post ${postId} canceled, skipping`);
    return;
  }

  await prisma.post.update({
    where: { id: postId },
    data: { status: "PROCESSING", attempts: { increment: 1 } },
  });

  // Resolve media paths
  const mediaIds = Array.from(new Set(post.items.flatMap((i) => i.mediaIds)));
  const media = mediaIds.length
    ? await prisma.mediaAsset.findMany({ where: { id: { in: mediaIds } } })
    : [];
  const pathById = new Map(media.map((m) => [m.id, m.path]));

  const items = post.items.map((i) => ({
    text: i.text,
    mediaPaths: i.mediaIds.map((id) => pathById.get(id)).filter(Boolean) as string[],
  }));

  try {
    const { session } = await loadAccountSession(post.accountId);
    const adapter = getPlatform(post.account.platform);

    const result = await adapter.publish(
      { session },
      {
        kind: post.kind,
        items,
        replyToUrl: post.replyToUrl,
        quoteUrl: post.quoteUrl,
      }
    );

    await prisma.post.update({
      where: { id: postId },
      data: {
        status: "POSTED",
        postedAt: new Date(),
        externalUrl: result.externalUrl ?? null,
        externalId: result.externalId ?? null,
        lastError: null,
      },
    });
    logger.info(`[worker] Posted ${postId} → ${result.externalUrl ?? "(unresolved url)"}`);
  } catch (e) {
    const msg = (e as Error).message;
    logger.error(`[worker] Failed ${postId}:`, msg);
    await prisma.post.update({
      where: { id: postId },
      data: { status: "FAILED", lastError: msg },
    });
    if (/logged out|session invalid|reauth/i.test(msg)) {
      await markAccountError(post.accountId, msg);
    }
    throw e; // let BullMQ retry
  }
}

const worker = new Worker<PostJobData>(
  POST_QUEUE,
  async (job) => processPost(job.data.postId),
  {
    connection,
    concurrency: 2,
    lockDuration: 5 * 60 * 1000,
  }
);

worker.on("ready", () => logger.info("[worker] Ready, waiting for jobs…"));
worker.on("failed", (job, err) =>
  logger.warn(`[worker] Job ${job?.id} failed:`, err.message)
);
worker.on("completed", (job) => logger.info(`[worker] Job ${job.id} completed`));

async function shutdown() {
  logger.info("[worker] Shutting down…");
  await worker.close();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
