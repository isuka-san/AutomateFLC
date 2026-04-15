import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../db.js";
import { cancelPost, createPost, listPosts } from "../services/post.service.js";

const postItemSchema = z.object({
  text: z.string().min(1).max(280),
  mediaIds: z.array(z.string()).max(4).default([]),
});

const createPostSchema = z.object({
  accountId: z.string(),
  kind: z.enum(["SINGLE", "THREAD", "REPLY", "QUOTE"]).default("SINGLE"),
  items: z.array(postItemSchema).min(1).max(25),
  replyToUrl: z.string().url().optional(),
  quoteUrl: z.string().url().optional(),
  scheduledAt: z
    .string()
    .datetime()
    .optional()
    .transform((v) => (v ? new Date(v) : undefined)),
});

export async function postsRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.get("/posts", async (req) => {
    const q = req.query as { status?: string; limit?: string };
    const posts = await listPosts(req.user.sub, {
      status: q.status,
      limit: q.limit ? Number(q.limit) : undefined,
    });
    return { posts };
  });

  app.get("/posts/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const post = await prisma.post.findFirst({
      where: { id, userId: req.user.sub },
      include: { items: { orderBy: { order: "asc" } }, account: true },
    });
    if (!post) return reply.code(404).send({ error: "Not found" });
    return { post };
  });

  app.post("/posts", async (req, reply) => {
    const body = createPostSchema.parse(req.body);
    try {
      const post = await createPost({
        userId: req.user.sub,
        accountId: body.accountId,
        kind: body.kind,
        items: body.items,
        replyToUrl: body.replyToUrl,
        quoteUrl: body.quoteUrl,
        scheduledAt: body.scheduledAt ?? null,
      });
      return { post };
    } catch (e) {
      return reply.code(400).send({ error: (e as Error).message });
    }
  });

  app.post("/posts/:id/cancel", async (req, reply) => {
    const { id } = req.params as { id: string };
    try {
      const post = await cancelPost(req.user.sub, id);
      return { post };
    } catch (e) {
      return reply.code(400).send({ error: (e as Error).message });
    }
  });
}
