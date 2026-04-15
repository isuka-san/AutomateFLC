import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../db.js";
import {
  getConversation,
  listConversations,
  queueDm,
  toggleInboxPolling,
} from "../services/dm.service.js";

const sendSchema = z.object({
  accountId: z.string(),
  toHandle: z.string().min(1).max(64),
  text: z.string().min(1).max(10000),
  mediaIds: z.array(z.string()).optional(),
  scheduledAt: z
    .string()
    .datetime()
    .optional()
    .transform((v) => (v ? new Date(v) : undefined)),
});

const pollingSchema = z.object({
  accountId: z.string(),
  enable: z.boolean(),
  everySec: z.number().int().min(60).max(3600).optional(),
});

const ruleSchema = z.object({
  id: z.string().optional(),
  accountId: z.string(),
  name: z.string().min(1).max(120),
  enabled: z.boolean().default(true),
  matchType: z.enum(["ALL", "KEYWORDS", "AI_CLASSIFY"]).default("AI_CLASSIFY"),
  keywords: z.array(z.string()).default([]),
  systemPrompt: z.string().min(10).max(5000),
  clientSignals: z.string().max(2000).default(""),
  examples: z
    .array(z.object({ question: z.string(), answer: z.string() }))
    .optional(),
  maxRepliesPerDay: z.number().int().min(1).max(500).default(30),
  minDelaySec: z.number().int().min(10).max(3600).default(60),
  maxDelaySec: z.number().int().min(10).max(7200).default(600),
  replyOnlyOnce: z.boolean().default(true),
});

export async function dmRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  // ── Conversations ────────────────────────────────────────────────
  app.get("/dm/conversations", async (req) => {
    const q = req.query as { accountId?: string };
    const conversations = await listConversations(req.user.sub, q.accountId);
    return { conversations };
  });

  app.get("/dm/conversations/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    try {
      const conversation = await getConversation(req.user.sub, id);
      return { conversation };
    } catch (e) {
      return reply.code(404).send({ error: (e as Error).message });
    }
  });

  // ── Send DM on demand ────────────────────────────────────────────
  app.post("/dm/send", async (req, reply) => {
    const body = sendSchema.parse(req.body);
    try {
      const result = await queueDm({ userId: req.user.sub, ...body });
      return result;
    } catch (e) {
      return reply.code(400).send({ error: (e as Error).message });
    }
  });

  // ── Inbox polling toggle ─────────────────────────────────────────
  app.post("/dm/polling", async (req, reply) => {
    const body = pollingSchema.parse(req.body);
    try {
      const r = await toggleInboxPolling({ userId: req.user.sub, ...body });
      return r;
    } catch (e) {
      return reply.code(400).send({ error: (e as Error).message });
    }
  });

  // ── Auto-reply rules CRUD ────────────────────────────────────────
  app.get("/dm/rules", async (req) => {
    const q = req.query as { accountId?: string };
    const rules = await prisma.autoReplyRule.findMany({
      where: {
        userId: req.user.sub,
        ...(q.accountId ? { accountId: q.accountId } : {}),
      },
      orderBy: { createdAt: "desc" },
    });
    return { rules };
  });

  app.post("/dm/rules", async (req, reply) => {
    const body = ruleSchema.parse(req.body);
    const acc = await prisma.socialAccount.findFirst({
      where: { id: body.accountId, userId: req.user.sub },
    });
    if (!acc) return reply.code(404).send({ error: "Account not found" });

    if (body.id) {
      const rule = await prisma.autoReplyRule.update({
        where: { id: body.id },
        data: {
          name: body.name,
          enabled: body.enabled,
          matchType: body.matchType,
          keywords: body.keywords,
          systemPrompt: body.systemPrompt,
          clientSignals: body.clientSignals,
          examples: body.examples ?? undefined,
          maxRepliesPerDay: body.maxRepliesPerDay,
          minDelaySec: body.minDelaySec,
          maxDelaySec: body.maxDelaySec,
          replyOnlyOnce: body.replyOnlyOnce,
        },
      });
      return { rule };
    }
    const rule = await prisma.autoReplyRule.create({
      data: {
        userId: req.user.sub,
        accountId: body.accountId,
        name: body.name,
        enabled: body.enabled,
        matchType: body.matchType,
        keywords: body.keywords,
        systemPrompt: body.systemPrompt,
        clientSignals: body.clientSignals,
        examples: body.examples ?? undefined,
        maxRepliesPerDay: body.maxRepliesPerDay,
        minDelaySec: body.minDelaySec,
        maxDelaySec: body.maxDelaySec,
        replyOnlyOnce: body.replyOnlyOnce,
      },
    });
    return { rule };
  });

  app.delete("/dm/rules/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const rule = await prisma.autoReplyRule.findFirst({
      where: { id, userId: req.user.sub },
    });
    if (!rule) return reply.code(404).send({ error: "Not found" });
    await prisma.autoReplyRule.delete({ where: { id } });
    return { ok: true };
  });

  app.get("/dm/rules/:id/logs", async (req, reply) => {
    const { id } = req.params as { id: string };
    const rule = await prisma.autoReplyRule.findFirst({
      where: { id, userId: req.user.sub },
    });
    if (!rule) return reply.code(404).send({ error: "Not found" });
    const logs = await prisma.autoReplyLog.findMany({
      where: { ruleId: id },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return { logs };
  });
}
