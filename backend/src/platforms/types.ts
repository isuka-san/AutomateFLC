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

export type DmSendInput = {
  toHandle: string;       // e.g. "elonmusk" (no @)
  text: string;
  mediaPaths?: string[];
};

export type DmSendResult = {
  externalMessageId?: string;
  externalConversationId?: string;
};

export type InboundMessage = {
  peerHandle: string;
  peerName?: string;
  peerAvatarUrl?: string;
  externalConversationId?: string;
  externalMessageId?: string;
  text: string;
  receivedAt: Date;
};

export type FetchInboxInput = {
  // Only return conversations whose last message is newer than this (inclusive)
  sinceISO?: string;
  // Max conversations to scan
  limit?: number;
};

export interface SocialPlatform {
  readonly platform: Platform;
  verifySession(session: SocialSession): Promise<{ ok: boolean; handle?: string; displayName?: string; reason?: string }>;
  publish(session: SocialSession, input: PlatformPostInput): Promise<PlatformPostResult>;
  // Optional DM capabilities (Twitter implements these)
  sendDirectMessage?(session: SocialSession, input: DmSendInput): Promise<DmSendResult>;
  fetchInbox?(session: SocialSession, input: FetchInboxInput): Promise<InboundMessage[]>;
}
