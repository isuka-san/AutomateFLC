import Fastify from "fastify";
import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import rateLimit from "@fastify/rate-limit";
import { env } from "./config.js";
import { registerAuth } from "./auth/plugin.js";
import { authRoutes } from "./routes/auth.js";
import { accountsRoutes } from "./routes/accounts.js";
import { postsRoutes } from "./routes/posts.js";
import { aiRoutes } from "./routes/ai.js";
import { mediaRoutes } from "./routes/media.js";
import { dmRoutes } from "./routes/dm.js";

export async function buildServer() {
  const app = Fastify({
    logger: { level: env.NODE_ENV === "production" ? "info" : "debug" },
    bodyLimit: 10 * 1024 * 1024, // 10 MB (cookie blobs can be large)
  });

  await app.register(cors, {
    origin: env.CORS_ORIGIN.split(",").map((o) => o.trim()),
    credentials: true,
  });

  await app.register(rateLimit, {
    max: 200,
    timeWindow: "1 minute",
  });

  await app.register(multipart, {
    limits: { fileSize: 200 * 1024 * 1024 }, // 200 MB
  });

  await registerAuth(app);

  app.get("/health", async () => ({ ok: true, now: new Date().toISOString() }));

  await app.register(authRoutes, { prefix: "/api" });
  await app.register(accountsRoutes, { prefix: "/api" });
  await app.register(postsRoutes, { prefix: "/api" });
  await app.register(aiRoutes, { prefix: "/api" });
  await app.register(mediaRoutes, { prefix: "/api" });
  await app.register(dmRoutes, { prefix: "/api" });

  return app;
}
