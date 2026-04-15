import { prisma } from "../db.js";
import { encrypt, decrypt } from "../lib/crypto.js";
import { getPlatform } from "../platforms/registry.js";
import type { Platform } from "@prisma/client";

/**
 * Storage state format expected by Playwright.
 * We accept either:
 *   - full Playwright storageState JSON
 *   - or an array of cookies (common Cookie Editor export)
 * and normalize to Playwright shape.
 */
type CookieEditorCookie = {
  name: string;
  value: string;
  domain: string;
  path?: string;
  expirationDate?: number;
  secure?: boolean;
  httpOnly?: boolean;
  sameSite?: string;
};

export function normalizeStorageState(raw: unknown): unknown {
  if (!raw) throw new Error("Empty session payload");

  // Already a Playwright storageState
  if (
    typeof raw === "object" &&
    raw !== null &&
    "cookies" in (raw as object) &&
    Array.isArray((raw as any).cookies)
  ) {
    return raw;
  }

  // Array of cookies (CookieEditor / EditThisCookie)
  if (Array.isArray(raw)) {
    const cookies = (raw as CookieEditorCookie[]).map((c) => ({
      name: c.name,
      value: c.value,
      domain: c.domain.startsWith(".") ? c.domain : `.${c.domain}`,
      path: c.path || "/",
      expires: c.expirationDate ? Math.floor(c.expirationDate) : -1,
      httpOnly: !!c.httpOnly,
      secure: c.secure !== false,
      sameSite:
        (c.sameSite?.toLowerCase() === "no_restriction"
          ? "None"
          : c.sameSite?.toLowerCase() === "lax"
          ? "Lax"
          : c.sameSite?.toLowerCase() === "strict"
          ? "Strict"
          : "Lax") as "Lax" | "Strict" | "None",
    }));
    return { cookies, origins: [] };
  }

  throw new Error("Unrecognized session format. Provide Playwright storageState or a cookie JSON array.");
}

export async function connectAccount(params: {
  userId: string;
  platform: Platform;
  sessionJson: unknown;
}) {
  const storage = normalizeStorageState(params.sessionJson);
  const adapter = getPlatform(params.platform);
  const verified = await adapter.verifySession({ session: storage });
  if (!verified.ok) throw new Error(`Session invalid: ${verified.reason ?? "unknown"}`);

  const handle = verified.handle ?? `unknown-${Date.now()}`;
  const sessionBlob = encrypt(JSON.stringify(storage));

  return prisma.socialAccount.upsert({
    where: {
      userId_platform_handle: {
        userId: params.userId,
        platform: params.platform,
        handle,
      },
    },
    create: {
      userId: params.userId,
      platform: params.platform,
      handle,
      displayName: verified.displayName,
      sessionBlob,
      status: "ACTIVE",
      lastCheckAt: new Date(),
      lastError: null,
    },
    update: {
      sessionBlob,
      status: "ACTIVE",
      lastCheckAt: new Date(),
      lastError: null,
    },
  });
}

export async function loadAccountSession(accountId: string) {
  const acc = await prisma.socialAccount.findUnique({ where: { id: accountId } });
  if (!acc) throw new Error("Account not found");
  if (!acc.sessionBlob) throw new Error("Account has no session");
  const session = JSON.parse(decrypt(acc.sessionBlob));
  return { account: acc, session };
}

export async function markAccountError(accountId: string, error: string) {
  await prisma.socialAccount.update({
    where: { id: accountId },
    data: { status: "NEEDS_REAUTH", lastError: error, lastCheckAt: new Date() },
  });
}
