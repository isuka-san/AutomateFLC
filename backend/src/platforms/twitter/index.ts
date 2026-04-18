import { chromium } from "playwright-extra";
// @ts-ignore - stealth plugin has no Playwright types
import stealth from "puppeteer-extra-plugin-stealth";
import type { Browser, BrowserContext, Page } from "playwright";
import { env } from "../../config.js";
import { logger } from "../../lib/logger.js";
import type {
  DmSendInput,
  DmSendResult,
  FetchInboxInput,
  InboundMessage,
  PlatformPostInput,
  PlatformPostResult,
  SocialPlatform,
  SocialSession,
} from "../types.js";

chromium.use(stealth());

// Sleep with jitter to avoid mechanical patterns
const sleep = (ms: number) =>
  new Promise((r) => setTimeout(r, ms + Math.floor(Math.random() * 400)));

async function withBrowser<T>(
  storageState: unknown,
  fn: (ctx: { browser: Browser; context: BrowserContext; page: Page }) => Promise<T>
): Promise<T> {
  const launchOpts: Record<string, unknown> = {
    headless: env.PLAYWRIGHT_HEADLESS,
    args: [
      "--no-sandbox",
      "--disable-blink-features=AutomationControlled",
      "--disable-dev-shm-usage",
      "--disable-gpu",
    ],
  };
  // In Docker, use system Chromium instead of Playwright-managed browser
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    launchOpts.executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  }
  const browser = (await chromium.launch(launchOpts)) as unknown as Browser;

  try {
    const context = await browser.newContext({
      userAgent: env.PLAYWRIGHT_USER_AGENT,
      viewport: { width: 1280, height: 900 },
      locale: "en-US",
      storageState: storageState as any,
    });
    const page = await context.newPage();
    return await fn({ browser, context, page });
  } finally {
    await browser.close().catch(() => {});
  }
}

async function isLoggedIn(page: Page): Promise<boolean> {
  await page.goto("https://x.com/home", { waitUntil: "domcontentloaded", timeout: 30000 });
  // Logged-in UI shows the composer toolbar button "SideNav_NewTweet_Button"
  const composer = page.getByTestId("SideNav_NewTweet_Button");
  try {
    await composer.waitFor({ state: "visible", timeout: 8000 });
    return true;
  } catch {
    return false;
  }
}

async function readCurrentHandle(page: Page): Promise<{ handle?: string; displayName?: string }> {
  try {
    await page.goto("https://x.com/home", { waitUntil: "domcontentloaded", timeout: 30000 });
    const profileLink = page.locator('a[data-testid="AppTabBar_Profile_Link"]');
    await profileLink.waitFor({ state: "visible", timeout: 10000 });
    const href = await profileLink.getAttribute("href");
    const handle = href?.replace(/^\//, "") || undefined;
    return { handle };
  } catch {
    return {};
  }
}

async function openComposer(page: Page) {
  await page.goto("https://x.com/compose/post", { waitUntil: "domcontentloaded", timeout: 30000 });
  const editor = page.locator('div[data-testid="tweetTextarea_0"]');
  await editor.waitFor({ state: "visible", timeout: 15000 });
  return editor;
}

async function typeInto(page: Page, index: number, text: string) {
  const editor = page.locator(`div[data-testid="tweetTextarea_${index}"]`);
  await editor.waitFor({ state: "visible", timeout: 15000 });
  await editor.click();
  // type slowly with small jitter
  for (const chunk of text.match(/[\s\S]{1,40}/g) ?? [text]) {
    await page.keyboard.type(chunk, { delay: 12 + Math.floor(Math.random() * 25) });
    await sleep(60);
  }
}

async function attachMedia(page: Page, paths: string[]) {
  if (!paths.length) return;
  const input = page.locator('input[data-testid="fileInput"]').first();
  await input.setInputFiles(paths);
  // wait for upload preview
  await page
    .locator('[data-testid="attachments"]')
    .waitFor({ state: "visible", timeout: 60000 });
  await sleep(1500);
}

async function addThreadItem(page: Page) {
  // "Add" button appears in composer for threads; data-testid is "addButton"
  const addBtn = page.locator('button[data-testid="addButton"]');
  await addBtn.click();
  await sleep(400);
}

async function submit(page: Page, isThread: boolean) {
  const selector = isThread
    ? 'button[data-testid="tweetButton"]'
    : 'button[data-testid="tweetButton"]';
  // When tweet button is disabled, selector matches but aria-disabled is set
  const btn = page.locator(selector).first();
  await btn.waitFor({ state: "visible", timeout: 15000 });
  // Use keyboard shortcut as more reliable fallback: Cmd/Ctrl+Enter
  await btn.click({ timeout: 10000 }).catch(async () => {
    await page.keyboard.press("Control+Enter");
  });
}

async function waitForPostedRedirect(page: Page, handle?: string): Promise<string | undefined> {
  // After posting, X closes the composer. We navigate to the profile to pick the latest tweet URL.
  if (!handle) return undefined;
  await sleep(2500);
  try {
    await page.goto(`https://x.com/${handle}`, { waitUntil: "domcontentloaded", timeout: 30000 });
    const firstStatus = page.locator('article a[href*="/status/"]').first();
    await firstStatus.waitFor({ state: "visible", timeout: 15000 });
    const href = await firstStatus.getAttribute("href");
    if (href) return `https://x.com${href}`;
  } catch (e) {
    logger.warn("[twitter] Could not resolve posted URL", (e as Error).message);
  }
  return undefined;
}

// ─────────────────────────────────────────────────────────────────────────────
// DM helpers
// ─────────────────────────────────────────────────────────────────────────────

async function openConversationWith(page: Page, handle: string) {
  const cleaned = handle.replace(/^@/, "").trim();
  await page.goto("https://x.com/messages/compose", {
    waitUntil: "domcontentloaded",
    timeout: 30000,
  });

  const searchInput = page.locator('input[data-testid="searchPeople"]');
  await searchInput.waitFor({ state: "visible", timeout: 15000 });
  await searchInput.click();
  await page.keyboard.type(cleaned, { delay: 30 });
  await sleep(1500);

  // Click the first result that matches the handle (case-insensitive)
  const candidate = page
    .locator('[data-testid="TypeaheadUser"]')
    .filter({ hasText: new RegExp(`@${cleaned}\\b`, "i") })
    .first();
  try {
    await candidate.waitFor({ state: "visible", timeout: 8000 });
    await candidate.click();
  } catch {
    // Fallback: just click the first result
    await page.locator('[data-testid="TypeaheadUser"]').first().click();
  }

  // Confirm: "Next" button enables once a recipient is selected
  const nextBtn = page.locator('[data-testid="nextButton"]');
  await nextBtn.click({ timeout: 10000 });

  // DM thread input appears
  await page
    .locator('[data-testid="dmComposerTextInput"]')
    .waitFor({ state: "visible", timeout: 15000 });
}

async function typeAndSendDm(page: Page, text: string, mediaPaths: string[] = []) {
  const input = page.locator('[data-testid="dmComposerTextInput"]');
  await input.click();
  for (const chunk of text.match(/[\s\S]{1,60}/g) ?? [text]) {
    await page.keyboard.type(chunk, { delay: 15 + Math.floor(Math.random() * 25) });
    await sleep(40);
  }

  if (mediaPaths.length) {
    const fileInput = page.locator('input[data-testid="fileInput"]').first();
    await fileInput.setInputFiles(mediaPaths);
    await sleep(2500);
  }

  await sleep(400);
  const sendBtn = page.locator('[data-testid="dmComposerSendButton"]');
  await sendBtn.click({ timeout: 10000 }).catch(async () => {
    await page.keyboard.press("Enter");
  });
  await sleep(1500);

  // Try to read conversation id from URL (/messages/<id>)
  const url = page.url();
  const match = url.match(/\/messages\/([^/?#]+)/);
  return {
    externalConversationId: match?.[1],
  };
}

async function scrapeInbox(
  page: Page,
  sinceISO?: string,
  limit = 20
): Promise<InboundMessage[]> {
  await page.goto("https://x.com/messages", {
    waitUntil: "domcontentloaded",
    timeout: 30000,
  });

  await page
    .locator('[data-testid="DM_Conversation_Search_Input"], [data-testid="DMDrawerHeader"]')
    .first()
    .waitFor({ state: "visible", timeout: 15000 })
    .catch(() => {});

  // Conversation rows are links like /messages/<id>
  const rows = await page
    .locator('a[href^="/messages/"]')
    .evaluateAll((as: Element[]) =>
      as
        .map((a) => (a as HTMLAnchorElement).href)
        .filter((h) => /\/messages\/[^/?#]+$/.test(h))
    );

  const unique = Array.from(new Set(rows)).slice(0, limit);
  const out: InboundMessage[] = [];
  const sinceTs = sinceISO ? new Date(sinceISO).getTime() : 0;

  for (const convoUrl of unique) {
    try {
      await page.goto(convoUrl, { waitUntil: "domcontentloaded", timeout: 30000 });
      await page
        .locator('[data-testid="DMDrawerHeader"], [data-testid="DM_Conversation_Container"]')
        .first()
        .waitFor({ state: "visible", timeout: 10000 })
        .catch(() => {});

      // Peer info from header
      const header = page
        .locator('[data-testid="DM_Conversation_Header"]')
        .first();
      let peerName = "";
      let peerHandle = "";
      try {
        peerName =
          (await header.locator('[data-testid="DM_Conversation_Name"]').first().innerText({ timeout: 3000 })) || "";
      } catch {}
      try {
        peerHandle =
          (await header.locator('[data-testid="DM_Conversation_Username"]').first().innerText({ timeout: 3000 })) || "";
      } catch {}
      peerHandle = peerHandle.replace(/^@/, "").trim();
      if (!peerHandle) {
        const m = convoUrl.match(/\/messages\/([^/?#]+)/);
        peerHandle = m?.[1] ?? "unknown";
      }

      // Collect last inbound messages
      const entries = page.locator('[data-testid="messageEntry"]');
      const count = await entries.count();
      // Walk from bottom up, keep only inbound
      const slice = Math.max(0, count - 15);
      for (let i = count - 1; i >= slice; i--) {
        const el = entries.nth(i);
        const isOutbound = await el.evaluate((node: Element) => {
          const e = node as HTMLElement;
          // Outbound messages are visually right-aligned; X adds a specific class.
          // Fallback: detect blue background fill.
          const style = window.getComputedStyle(e);
          return /flex-end/.test(style.alignSelf || style.justifyContent || "");
        }).catch(() => false);

        if (isOutbound) continue;

        const text = (await el.innerText().catch(() => "")).trim();
        if (!text) continue;

        // Parse timestamp from `<time>` if present
        let receivedAt = new Date();
        const timeAttr = await el
          .locator("time")
          .first()
          .getAttribute("datetime")
          .catch(() => null);
        if (timeAttr) {
          const d = new Date(timeAttr);
          if (!isNaN(d.getTime())) receivedAt = d;
        }
        if (receivedAt.getTime() < sinceTs) continue;

        const convoMatch = convoUrl.match(/\/messages\/([^/?#]+)/);
        const externalMessageId =
          (await el.getAttribute("data-key").catch(() => null)) ||
          `${convoMatch?.[1] ?? ""}-${receivedAt.getTime()}`;

        out.push({
          peerHandle,
          peerName: peerName || undefined,
          externalConversationId: convoMatch?.[1],
          externalMessageId,
          text,
          receivedAt,
        });
      }
      await sleep(600);
    } catch (e) {
      logger.warn(`[twitter] Inbox scrape failed for ${convoUrl}:`, (e as Error).message);
    }
  }
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────

export const twitterAdapter: SocialPlatform = {
  platform: "TWITTER",

  async verifySession(session: SocialSession) {
    const storage = session.session;
    if (!storage) return { ok: false, reason: "No session" };
    return withBrowser(storage, async ({ page }) => {
      const ok = await isLoggedIn(page);
      if (!ok) return { ok: false, reason: "Not logged in" };
      const { handle } = await readCurrentHandle(page);
      return { ok: true, handle };
    });
  },

  async publish(
    session: SocialSession,
    input: PlatformPostInput
  ): Promise<PlatformPostResult> {
    const storage = session.session;
    if (!storage) throw new Error("Missing Twitter session");

    return withBrowser(storage, async ({ page }) => {
      const ok = await isLoggedIn(page);
      if (!ok) throw new Error("Twitter session invalid / logged out");

      const { handle } = await readCurrentHandle(page);

      // Reply / Quote: navigate to source URL first
      if (input.kind === "REPLY" && input.replyToUrl) {
        await page.goto(input.replyToUrl, { waitUntil: "domcontentloaded", timeout: 30000 });
        await page.locator('[data-testid="reply"]').first().click();
        await page.locator('div[data-testid="tweetTextarea_0"]').waitFor({ state: "visible" });
      } else if (input.kind === "QUOTE" && input.quoteUrl) {
        // Open composer with quote via URL param
        await page.goto(
          `https://x.com/compose/post?url=${encodeURIComponent(input.quoteUrl)}`,
          { waitUntil: "domcontentloaded", timeout: 30000 }
        );
        await page.locator('div[data-testid="tweetTextarea_0"]').waitFor({ state: "visible" });
      } else {
        await openComposer(page);
      }

      const items = input.items;
      for (let i = 0; i < items.length; i++) {
        if (i > 0) await addThreadItem(page);
        await typeInto(page, i, items[i].text);
        if (items[i].mediaPaths.length) {
          await attachMedia(page, items[i].mediaPaths);
        }
        await sleep(500);
      }

      const isThread = items.length > 1;
      await submit(page, isThread);
      await sleep(3000);

      const externalUrl = await waitForPostedRedirect(page, handle);
      return { externalUrl };
    });
  },

  async sendDirectMessage(
    session: SocialSession,
    input: DmSendInput
  ): Promise<DmSendResult> {
    const storage = session.session;
    if (!storage) throw new Error("Missing Twitter session");
    return withBrowser(storage, async ({ page }) => {
      const ok = await isLoggedIn(page);
      if (!ok) throw new Error("Twitter session invalid / logged out");
      await openConversationWith(page, input.toHandle);
      const { externalConversationId } = await typeAndSendDm(
        page,
        input.text,
        input.mediaPaths ?? []
      );
      return { externalConversationId };
    });
  },

  async fetchInbox(
    session: SocialSession,
    input: FetchInboxInput
  ): Promise<InboundMessage[]> {
    const storage = session.session;
    if (!storage) throw new Error("Missing Twitter session");
    return withBrowser(storage, async ({ page }) => {
      const ok = await isLoggedIn(page);
      if (!ok) throw new Error("Twitter session invalid / logged out");
      return scrapeInbox(page, input.sinceISO, input.limit ?? 15);
    });
  },
};
