import type { FastifyInstance } from "fastify";
import fs from "node:fs/promises";
import path from "node:path";
import { nanoid } from "nanoid";
import { prisma } from "../db.js";
import { env } from "../config.js";

function inferKind(mime: string): string {
  if (mime.startsWith("image/gif")) return "gif";
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  return "other";
}

export async function mediaRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.post("/media/upload", async (req, reply) => {
    const parts = req.files();
    const saved: any[] = [];
    await fs.mkdir(env.UPLOAD_DIR, { recursive: true });

    for await (const part of parts) {
      const ext = path.extname(part.filename) || "";
      const filename = `${nanoid()}${ext}`;
      const dest = path.join(env.UPLOAD_DIR, filename);
      await fs.writeFile(dest, await part.toBuffer());
      const stat = await fs.stat(dest);
      const asset = await prisma.mediaAsset.create({
        data: {
          userId: req.user.sub,
          filename: part.filename,
          path: dest,
          mimeType: part.mimetype,
          size: stat.size,
          kind: inferKind(part.mimetype),
        },
      });
      saved.push(asset);
    }
    return { assets: saved };
  });

  app.get("/media", async (req) => {
    const assets = await prisma.mediaAsset.findMany({
      where: { userId: req.user.sub },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    return { assets };
  });
}
