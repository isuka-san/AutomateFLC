import { Worker } from "bullmq";
import {
  connection,
  POST_QUEUE,
  DM_QUEUE,
  INBOX_QUEUE,
  type PostJobData,
  type DmJobData,
  type InboxJobData,
} from "./queue/index.js";
import { prisma } from "./db.js";
import { loadAccountSession, markAccountError } from "./services/account.service.js";
import { getPlatform } from "./platforms/registry.js";
import { logger } from "./lib/logger.js";
import { ingestInbound, onInboundMessage } from "./services/autoreply.service.js";

// ─────────────────────────────────────────────────────────────────────────────
// Posts
// ─────────────────────────────────────────────────────────────────────────────
async function processPost(postId: string) {
  const post = await prisma.post.findUnique({
    where: { id: postId },
    include: { items: { orderBy: { order: "asc" } }, account: true },
  });
  if (!post) throw new Error(`Post ${postId} not found`);
  if (post.status === "CANCELED") return;

  await prisma.post.update({
    where: { id: postId },
    data: { status: "PROCESSING", attempts: { increment: 1 } },
  });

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
    logger.info(`[worker:post] Posted ${postId} → ${result.externalUrl ?? "(unresolved)"}`);
  } catch (e) {
    const msg = (e as Error).message;
    logger.error(`[worker:post] Failed ${postId}:`, msg);
    await prisma.post.update({
      where: { id: postId },
      data: { status: "FAILED", lastError: msg },
    });
    if (/logged out|session invalid|reauth/i.test(msg)) {
      await markAccountError(post.accountId, msg);
    }
    throw e;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// DMs
// ─────────────────────────────────────────────────────────────────────────────
async function processDm(dmId: string) {
  const dm = await prisma.directMessage.findUnique({
    where: { id: dmId },
    include: { conversation: { include: { account: true } } },
  });
  if (!dm) throw new Error(`DM ${dmId} not found`);
  if (dm.direction !== "OUTBOUND") return;
  if (dm.status === "SENT") return;

  await prisma.directMessage.update({
    where: { id: dmId },
    data: { attempts: { increment: 1 } },
  });

  const mediaIds = dm.mediaIds ?? [];
  const media = mediaIds.length
    ? await prisma.mediaAsset.findMany({ where: { id: { in: mediaIds } } })
    : [];
  const mediaPaths = media.map((m) => m.path);

  try {
    const { session } = await loadAccountSession(dm.accountId);
    const adapter = getPlatform(dm.conversation.account.platform);
    if (!adapter.sendDirectMessage) {
      throw new Error(`Platform ${dm.conversation.account.platform} does not support DMs`);
    }

    const result = await adapter.sendDirectMessage(
      { session },
      {
        toHandle: dm.conversation.peerHandle,
        text: dm.text,
        mediaPaths,
      }
    );

    await prisma.directMessage.update({
      where: { id: dmId },
      data: {
        status: "SENT",
        postedAt: new Date(),
        externalId: result.externalMessageId ?? null,
        lastError: null,
      },
    });
    await prisma.dmConversation.update({
      where: { id: dm.conversationId },
      data: {
        lastMessageAt: new Date(),
        externalId: result.externalConversationId ?? undefined,
      },
    });

    logger.info(`[worker:dm] Sent DM ${dmId} → @${dm.conversation.peerHandle}`);
  } catch (e) {
    const msg = (e as Error).message;
    logger.error(`[worker:dm] Failed ${dmId}:`, msg);
    await prisma.directMessage.update({
      where: { id: dmId },
      data: { status: "FAILED", lastError: msg },
    });
    if (/logged out|session invalid|reauth/i.test(msg)) {
      await markAccountError(dm.accountId, msg);
    }
    throw e;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Inbox polling
// ─────────────────────────────────────────────────────────────────────────────
async function processInbox(accountId: string) {
  const acc = await prisma.socialAccount.findUnique({ where: { id: accountId } });
  if (!acc || !acc.inboxPollEnabled) return;

  try {
    const { session } = await loadAccountSession(accountId);
    const adapter = getPlatform(acc.platform);
    if (!adapter.fetchInbox) return;

    const sinceISO = acc.inboxLastPollAt
      ? new Date(acc.inboxLastPollAt.getTime() - 60_000).toISOString() // overlap 1min
      : new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    const inbound = await adapter.fetchInbox({ session }, { sinceISO, limit: 15 });

    let processed = 0;
    for (const m of inbound) {
      const result = await ingestInbound({
        accountId,
        peerHandle: m.peerHandle,
        peerName: m.peerName,
        externalConversationId: m.externalConversationId,
        externalMessageId: m.externalMessageId,
        text: m.text,
        receivedAt: m.receivedAt,
      });
      if (result.isNew) {
        processed++;
        await onInboundMessage({
          accountId,
          conversationId: result.conversation.id,
          messageId: result.message.id,
        }).catch((e) => logger.warn("[worker:inbox] auto-reply trigger failed:", e.message));
      }
    }

    await prisma.socialAccount.update({
      where: { id: accountId },
      data: { inboxLastPollAt: new Date() },
    });
    logger.info(`[worker:inbox] ${accountId} polled, ${processed} new inbound`);
  } catch (e) {
    const msg = (e as Error).message;
    logger.warn(`[worker:inbox] ${accountId} failed:`, msg);
    if (/logged out|session invalid|reauth/i.test(msg)) {
      await markAccountError(accountId, msg);
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Workers
// ─────────────────────────────────────────────────────────────────────────────
const postWorker = new Worker<PostJobData>(
  POST_QUEUE,
  async (job) => processPost(job.data.postId),
  { connection, concurrency: 2, lockDuration: 5 * 60 * 1000 }
);

const dmWorker = new Worker<DmJobData>(
  DM_QUEUE,
  async (job) => processDm(job.data.dmId),
  { connection, concurrency: 1, lockDuration: 5 * 60 * 1000 }
);

const inboxWorker = new Worker<InboxJobData>(
  INBOX_QUEUE,
  async (job) => processInbox(job.data.accountId),
  { connection, concurrency: 1, lockDuration: 10 * 60 * 1000 }
);

for (const [name, w] of [
  ["post", postWorker],
  ["dm", dmWorker],
  ["inbox", inboxWorker],
] as const) {
  w.on("ready", () => logger.info(`[worker:${name}] Ready`));
  w.on("failed", (job, err) =>
    logger.warn(`[worker:${name}] Job ${job?.id} failed:`, err.message)
  );
}

async function shutdown() {
  logger.info("[worker] Shutting down…");
  await Promise.all([postWorker.close(), dmWorker.close(), inboxWorker.close()]);
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
