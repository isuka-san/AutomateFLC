import type { Platform } from "@prisma/client";

export type PlatformPostItem = {
  text: string;
  mediaPaths: string[];
};

export type PlatformPostInput = {
  kind: "SINGLE" | "THREAD" | "REPLY" | "QUOTE";
  items: PlatformPostItem[];
  replyToUrl?: string | null;
  quoteUrl?: string | null;
};

export type PlatformPostResult = {
  externalUrl?: string;
  externalId?: string;
};

export type SocialSession = {
  // Raw session (platform-specific: Playwright storageState, OAuth tokens, etc.)
  session?: unknown;
  credentials?: unknown;
};

export interface SocialPlatform {
  readonly platform: Platform;
  verifySession(session: SocialSession): Promise<{ ok: boolean; handle?: string; displayName?: string; reason?: string }>;
  publish(session: SocialSession, input: PlatformPostInput): Promise<PlatformPostResult>;
}
