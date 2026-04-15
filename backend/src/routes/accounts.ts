import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../db.js";
import { connectAccount, loadAccountSession } from "../services/account.service.js";
import { getPlatform } from "../platforms/registry.js";

const connectSchema = z.object({
  platform: z.enum(["TWITTER", "YOUTUBE", "INSTAGRAM", "TIKTOK"]),
  session: z.any(), // cookies array OR Playwright storageState
});

export async function accountsRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.get("/accounts", async (req) => {
    const accounts = await prisma.socialAccount.findMany({
      where: { userId: req.user.sub },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        platform: true,
        handle: true,
        displayName: true,
        avatarUrl: true,
        status: true,
        lastCheckAt: true,
        lastError: true,
        createdAt: true,
        inboxPollEnabled: true,
        inboxLastPollAt: true,
      },
    });
    return { accounts };
  });

  app.post("/accounts/connect", async (req, reply) => {
    const body = connectSchema.parse(req.body);
    try {
      const account = await connectAccount({
        userId: req.user.sub,
        platform: body.platform,
        sessionJson: body.session,
      });
      return { account };
    } catch (e) {
      return reply.code(400).send({ error: (e as Error).message });
    }
  });

  app.post("/accounts/:id/verify", async (req, reply) => {
    const { id } = req.params as { id: string };
    const acc = await prisma.socialAccount.findFirst({
      where: { id, userId: req.user.sub },
    });
    if (!acc) return reply.code(404).send({ error: "Not found" });

    try {
      const { session } = await loadAccountSession(id);
      const adapter = getPlatform(acc.platform);
      const result = await adapter.verifySession({ session });
      await prisma.socialAccount.update({
        where: { id },
        data: {
          status: result.ok ? "ACTIVE" : "NEEDS_REAUTH",
          lastCheckAt: new Date(),
          lastError: result.ok ? null : result.reason ?? "Invalid session",
          handle: result.handle ?? acc.handle,
        },
      });
      return { ok: result.ok, handle: result.handle, reason: result.reason };
    } catch (e) {
      return reply.code(500).send({ error: (e as Error).message });
    }
  });

  app.delete("/accounts/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const acc = await prisma.socialAccount.findFirst({
      where: { id, userId: req.user.sub },
    });
    if (!acc) return reply.code(404).send({ error: "Not found" });
    await prisma.socialAccount.delete({ where: { id } });
    return { ok: true };
  });
}
