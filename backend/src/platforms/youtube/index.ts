import type { SocialPlatform } from "../types.js";

/**
 * Placeholder. Implement via YouTube Data API v3 (OAuth).
 * - Store OAuth tokens (access + refresh) in `credentialsBlob` (encrypted).
 * - `publish` uploads video (resumable) and sets metadata.
 */
export const youtubeAdapter: SocialPlatform = {
  platform: "YOUTUBE",
  async verifySession() {
    return { ok: false, reason: "YouTube adapter not implemented yet" };
  },
  async publish() {
    throw new Error("YouTube adapter not implemented yet");
  },
};
