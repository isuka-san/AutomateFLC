import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { generateTweets } from "../services/ai.service.js";

const genSchema = z.object({
  topic: z.string().min(3).max(500),
  tone: z.string().max(80).optional(),
  format: z.enum(["single", "thread"]).default("single"),
  length: z.number().int().min(2).max(20).optional(),
  language: z.string().max(10).default("fr"),
  audience: z.string().max(200).optional(),
  extraInstructions: z.string().max(1000).optional(),
});

export async function aiRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.post("/ai/generate", async (req, reply) => {
    const body = genSchema.parse(req.body);
    try {
      const tweets = await generateTweets(body);
      return { tweets };
    } catch (e) {
      return reply.code(500).send({ error: (e as Error).message });
    }
  });
}
