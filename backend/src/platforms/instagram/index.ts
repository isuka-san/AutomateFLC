import type { SocialPlatform } from "../types.js";

/**
 * Placeholder. Two possible backends:
 * - Instagram Graph API (requires Business/Creator account + FB App review)
 * - Fallback Playwright automation like Twitter (more fragile)
 */
export const instagramAdapter: SocialPlatform = {
  platform: "INSTAGRAM",
  async verifySession() {
    return { ok: false, reason: "Instagram adapter not implemented yet" };
  },
  async publish() {
    throw new Error("Instagram adapter not implemented yet");
  },
};
