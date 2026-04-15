import type { SocialPlatform } from "../types.js";

/**
 * Placeholder. TikTok Content Posting API (OAuth) — or fallback Playwright.
 */
export const tiktokAdapter: SocialPlatform = {
  platform: "TIKTOK",
  async verifySession() {
    return { ok: false, reason: "TikTok adapter not implemented yet" };
  },
  async publish() {
    throw new Error("TikTok adapter not implemented yet");
  },
};
