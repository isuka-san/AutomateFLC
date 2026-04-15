import { prisma } from "../db.js";
import { classifyAndReply } from "./ai.service.js";
import { queueDm } from "./dm.service.js";
import { logger } from "../lib/logger.js";

const DAY_MS = 24 * 60 * 60 * 1000;

function pickRuleForInbound(rules: any[], inboundText: string) {
  const lower = inboundText.toLowerCase();
  for (const r of rules) {
    if (!r.enabled) continue;
    if (r.matchType === "ALL") return r;
    if (r.matchType === "KEYWORDS") {
      const hit = (r.keywords as string[]).some((k) => lower.includes(k.toLowerCase()));
      if (hit) return r;
    }
    if (r.matchType === "AI_CLASSIFY") return r;
  }
  return null;
}

export async function onInboundMessage(params: {
  accountId: string;
  conversationId: string;
  messageId: string;
}) {
  const msg = await prisma.directMessage.findUnique({
    where: { id: params.messageId },
  });
  if (!msg || msg.direction !== "INBOUND") return;

  const convo = await prisma.dmConversation.findUnique({
    where: { id: params.conversationId },
    include: { account: true },
  });
  if (!convo) return;

  const rules = await prisma.autoReplyRule.findMany({
    where: {
      accountId: convo.accountId,
      enabled: true,
    },
    orderBy: { createdAt: "asc" },
  });
  if (!rules.length) return;

  const rule = pickRuleForInbound(rules, msg.text);
  if (!rule) return;

  // Rate limit per day
  if (rule.repliesSent > 0 && rule.lastRunAt) {
    // Count replies in the last 24h linked to this rule
    const since = new Date(Date.now() - DAY_MS);
    const replies24h = await prisma.directMessage.count({
      where: {
        autoReplyRuleId: rule.id,
        createdAt: { gte: since },
        direction: "OUTBOUND",
      },
    });
    if (replies24h >= rule.maxRepliesPerDay) {
      await prisma.autoReplyLog.create({
        data: {
          ruleId: rule.id,
          conversationId: convo.id,
          inboundMessageId: msg.id,
          action: "skipped",
          reason: `Daily cap reached (${replies24h}/${rule.maxRepliesPerDay})`,
        },
      });
      return;
    }
  }

  // Reply-only-once check
  if (rule.replyOnlyOnce) {
    const already = await prisma.directMessage.findFirst({
      where: {
        conversationId: convo.id,
        direction: "OUTBOUND",
        autoReplyRuleId: rule.id,
      },
    });
    if (already) {
      await prisma.autoReplyLog.create({
        data: {
          ruleId: rule.id,
          conversationId: convo.id,
          inboundMessageId: msg.id,
          action: "skipped",
          reason: "Already replied once to this conversation",
        },
      });
      return;
    }
  }

  // Pull last few messages for context
  const history = await prisma.directMessage.findMany({
    where: { conversationId: convo.id, id: { not: msg.id } },
    orderBy: { createdAt: "asc" },
    take: 10,
  });

  let decision;
  try {
    decision = await classifyAndReply({
      inboundText: msg.text,
      peerHandle: convo.peerHandle,
      peerName: convo.peerName ?? undefined,
      history: history.map((h) => ({
        role: h.direction === "OUTBOUND" ? "me" : "peer",
        text: h.text,
      })),
      systemPrompt: rule.systemPrompt,
      clientSignals: rule.clientSignals ?? "",
      examples: (rule.examples as any) ?? undefined,
    });
  } catch (e) {
    logger.warn("[auto-reply] AI decision failed:", (e as Error).message);
    await prisma.autoReplyLog.create({
      data: {
        ruleId: rule.id,
        conversationId: convo.id,
        inboundMessageId: msg.id,
        action: "failed",
        reason: (e as Error).message,
      },
    });
    return;
  }

  // Persist classification back on the conversation
  await prisma.dmConversation.update({
    where: { id: convo.id },
    data: {
      isPotentialClient: decision.isPotentialClient,
      tags: Array.from(new Set([...(convo.tags || []), ...(decision.tags || [])])),
      autoReplyRuleId: rule.id,
    },
  });

  if (!decision.shouldReply || !decision.reply?.trim()) {
    await prisma.autoReplyLog.create({
      data: {
        ruleId: rule.id,
        conversationId: convo.id,
        inboundMessageId: msg.id,
        action: "skipped",
        reason: decision.reasoning?.slice(0, 500) ?? "AI decided not to reply",
      },
    });
    return;
  }

  // Jittered delay to feel human
  const delayMs =
    (rule.minDelaySec + Math.floor(Math.random() * (rule.maxDelaySec - rule.minDelaySec + 1))) * 1000;
  const scheduledAt = new Date(Date.now() + delayMs);

  const { dm } = await queueDm({
    userId: rule.userId,
    accountId: convo.accountId,
    toHandle: convo.peerHandle,
    text: decision.reply.trim(),
    scheduledAt,
    triggeredByDmId: msg.id,
    autoReplyRuleId: rule.id,
  });

  await prisma.autoReplyRule.update({
    where: { id: rule.id },
    data: { repliesSent: { increment: 1 }, lastRunAt: new Date() },
  });

  await prisma.autoReplyLog.create({
    data: {
      ruleId: rule.id,
      conversationId: convo.id,
      inboundMessageId: msg.id,
      outboundMessageId: dm.id,
      action: "replied",
      reason: `confidence=${decision.confidence.toFixed(2)} client=${decision.isPotentialClient}`,
    },
  });
}

export async function ingestInbound(params: {
  accountId: string;
  peerHandle: string;
  peerName?: string;
  externalConversationId?: string;
  externalMessageId?: string;
  text: string;
  receivedAt: Date;
}) {
  const convo = await prisma.dmConversation.upsert({
    where: {
      accountId_peerHandle: {
        accountId: params.accountId,
        peerHandle: params.peerHandle,
      },
    },
    create: {
      accountId: params.accountId,
      peerHandle: params.peerHandle,
      peerName: params.peerName,
      externalId: params.externalConversationId,
      lastMessageAt: params.receivedAt,
      lastSeenExtId: params.externalMessageId,
    },
    update: {
      peerName: params.peerName ?? undefined,
      externalId: params.externalConversationId ?? undefined,
      lastMessageAt: params.receivedAt,
      lastSeenExtId: params.externalMessageId ?? undefined,
    },
  });

  // Dedupe on externalMessageId when available
  if (params.externalMessageId) {
    const dup = await prisma.directMessage.findFirst({
      where: {
        conversationId: convo.id,
        externalId: params.externalMessageId,
      },
    });
    if (dup) return { conversation: convo, message: dup, isNew: false };
  }

  const msg = await prisma.directMessage.create({
    data: {
      conversationId: convo.id,
      accountId: params.accountId,
      direction: "INBOUND",
      status: "RECEIVED",
      text: params.text,
      externalId: params.externalMessageId,
      receivedAt: params.receivedAt,
    },
  });

  return { conversation: convo, message: msg, isNew: true };
}
