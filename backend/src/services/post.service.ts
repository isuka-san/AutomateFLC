import type { PostKind } from "@prisma/client";
import { prisma } from "../db.js";
import { postQueue, type PostJobData } from "../queue/index.js";

export type CreatePostInput = {
  userId: string;
  accountId: string;
  kind: PostKind;
  items: { text: string; mediaIds?: string[] }[];
  replyToUrl?: string;
  quoteUrl?: string;
  scheduledAt?: Date | null;
};

export async function createPost(input: CreatePostInput) {
  if (!input.items.length) throw new Error("At least one item is required");

  // Tweet length validation
  for (const [i, it] of input.items.entries()) {
    if (it.text.length > 280) {
      throw new Error(`Item ${i + 1} exceeds 280 characters`);
    }
  }

  const acc = await prisma.socialAccount.findFirst({
    where: { id: input.accountId, userId: input.userId },
  });
  if (!acc) throw new Error("Account not found or not owned by user");

  const status = input.scheduledAt ? "SCHEDULED" : "PROCESSING";
  const post = await prisma.post.create({
    data: {
      userId: input.userId,
      accountId: input.accountId,
      kind: input.kind,
      status,
      replyToUrl: input.replyToUrl ?? null,
      quoteUrl: input.quoteUrl ?? null,
      scheduledAt: input.scheduledAt ?? null,
      items: {
        create: input.items.map((it, order) => ({
          order,
          text: it.text,
          mediaIds: it.mediaIds ?? [],
        })),
      },
    },
    include: { items: { orderBy: { order: "asc" } } },
  });

  const delay = input.scheduledAt
    ? Math.max(input.scheduledAt.getTime() - Date.now(), 0)
    : 0;

  const job = await postQueue.add(
    "publish",
    { postId: post.id } satisfies PostJobData,
    {
      delay,
      attempts: 3,
      backoff: { type: "exponential", delay: 30_000 },
      removeOnComplete: { count: 1000 },
      removeOnFail: { count: 1000 },
    }
  );

  await prisma.post.update({
    where: { id: post.id },
    data: { jobId: job.id ?? null },
  });

  return post;
}

export async function cancelPost(userId: string, postId: string) {
  const post = await prisma.post.findFirst({ where: { id: postId, userId } });
  if (!post) throw new Error("Post not found");
  if (post.status === "POSTED") throw new Error("Cannot cancel a posted post");

  if (post.jobId) {
    const job = await postQueue.getJob(post.jobId);
    await job?.remove().catch(() => {});
  }
  return prisma.post.update({
    where: { id: postId },
    data: { status: "CANCELED" },
  });
}

export async function listPosts(userId: string, params: { status?: string; limit?: number } = {}) {
  return prisma.post.findMany({
    where: {
      userId,
      ...(params.status ? { status: params.status as any } : {}),
    },
    include: { items: { orderBy: { order: "asc" } }, account: true },
    orderBy: [{ scheduledAt: "asc" }, { createdAt: "desc" }],
    take: params.limit ?? 100,
  });
}
