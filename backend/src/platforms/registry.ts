import type { Platform } from "@prisma/client";
import type { SocialPlatform } from "./types.js";
import { twitterAdapter } from "./twitter/index.js";

const registry: Partial<Record<Platform, SocialPlatform>> = {
  TWITTER: twitterAdapter,
  // YOUTUBE: youtubeAdapter,
  // INSTAGRAM: instagramAdapter,
  // TIKTOK: tiktokAdapter,
};

export function getPlatform(platform: Platform): SocialPlatform {
  const p = registry[platform];
  if (!p) throw new Error(`Platform not implemented: ${platform}`);
  return p;
}
