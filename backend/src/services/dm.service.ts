import { prisma } from "../db.js";
import { dmQueue, inboxQueue, type DmJobData, type InboxJobData } from "../queue/index.js";

export type SendDmInput = {
  userId: string;
  accountId: string;
  toHandle: string;
  text: string;
  mediaIds?: string[];
  scheduledAt?: Date | null;
  triggeredByDmId?: string;
  autoReplyRuleId?: string;
};

export async function queueDm(input: SendDmInput) {
  if (!input.text.trim()) throw new Error("Message text is required");
  if (input.text.length > 10000) throw new Error("Message too long");

  const acc = await prisma.socialAccount.findFirst({
    where: { id: input.accountId, userId: input.userId },
  });
  if (!acc) throw new Error("Account not found");

  const handle = input.toHandle.replace(/^@/, "").trim();

  const convo = await prisma.dmConversation.upsert({
    where: { accountId_peerHandle: { accountId: input.accountId, peerHandle: handle } },
    create: {
      accountId: input.accountId,
      peerHandle: handle,
    },
    update: {},
  });

  const dm = await prisma.directMessage.create({
    data: {
      conversationId: convo.id,
      accountId: input.accountId,
      direction: "OUTBOUND",
      status: "PENDING",
      text: input.text,
      mediaIds: input.mediaIds ?? [],
      scheduledAt: input.scheduledAt ?? null,
      triggeredByDmId: input.triggeredByDmId ?? null,
      autoReplyRuleId: input.autoReplyRuleId ?? null,
    },
  });

  const delay = input.scheduledAt
    ? Math.max(input.scheduledAt.getTime() - Date.now(), 0)
    : 0;

  const job = await dmQueue.add(
    "send-dm",
    { dmId: dm.id } satisfies DmJobData,
    {
      delay,
      attempts: 3,
      backoff: { type: "exponential", delay: 60_000 },
      removeOnComplete: { count: 1000 },
      removeOnFail: { count: 1000 },
    }
  );

  await prisma.directMessage.update({
    where: { id: dm.id },
    data: { jobId: job.id ?? null },
  });

  return { dm, conversation: convo };
}

export async function toggleInboxPolling(params: {
  userId: string;
  accountId: string;
  enable: boolean;
  everySec?: number;
}) {
  const acc = await prisma.socialAccount.findFirst({
    where: { id: params.accountId, userId: params.userId },
  });
  if (!acc) throw new Error("Account not found");

  // Cancel any existing repeatable job for this account
  const repeatables = await inboxQueue.getRepeatableJobs();
  for (const r of repeatables) {
    if (r.name === "poll-inbox" && r.id === `inbox-${acc.id}`) {
      await inboxQueue.removeRepeatableByKey(r.key);
    }
  }

  if (!params.enable) {
    await prisma.socialAccount.update({
      where: { id: acc.id },
      data: { inboxPollEnabled: false, inboxPollJobId: null },
    });
    return { enabled: false };
  }

  const every = Math.max((params.everySec ?? 300) * 1000, 60_000);
  await inboxQueue.add(
    "poll-inbox",
    { accountId: acc.id } satisfies InboxJobData,
    {
      repeat: { every, immediately: true },
      jobId: `inbox-${acc.id}`,
      removeOnComplete: { count: 200 },
      removeOnFail: { count: 200 },
    }
  );

  await prisma.socialAccount.update({
    where: { id: acc.id },
    data: { inboxPollEnabled: true, inboxPollJobId: `inbox-${acc.id}` },
  });
  return { enabled: true };
}

export async function listConversations(userId: string, accountId?: string) {
  const accounts = await prisma.socialAccount.findMany({
    where: { userId },
    select: { id: true },
  });
  const accountIds = accounts.map((a) => a.id);

  return prisma.dmConversation.findMany({
    where: {
      accountId: accountId ? accountId : { in: accountIds },
    },
    include: {
      account: { select: { id: true, platform: true, handle: true } },
      messages: { orderBy: { createdAt: "desc" }, take: 1 },
    },
    orderBy: { lastMessageAt: "desc" },
    take: 200,
  });
}

export async function getConversation(userId: string, conversationId: string) {
  const convo = await prisma.dmConversation.findFirst({
    where: {
      id: conversationId,
      account: { userId },
    },
    include: {
      account: true,
      messages: { orderBy: { createdAt: "asc" }, take: 200 },
    },
  });
  if (!convo) throw new Error("Conversation not found");
  return convo;
}
