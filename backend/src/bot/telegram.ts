import { Bot, Context, InlineKeyboard, InputFile } from "grammy";
import { env } from "../config.js";
import { prisma } from "../db.js";
import { createPost } from "../services/post.service.js";
import { queueDm } from "../services/dm.service.js";
import { generateTweets } from "../services/ai.service.js";
import { logger } from "../lib/logger.js";
import fs from "node:fs/promises";
import path from "node:path";
import { nanoid } from "nanoid";

if (!env.TELEGRAM_BOT_TOKEN) {
  throw new Error("TELEGRAM_BOT_TOKEN required. Get one from @BotFather on Telegram.");
}

const bot = new Bot(env.TELEGRAM_BOT_TOKEN);

async function getUser(ctx: Context) {
  const telegramId = String(ctx.from?.id);
  const user = await prisma.user.findFirst({
    where: { telegramId },
  });
  if (!user) {
    await ctx.reply(
      "Ton compte Telegram n'est pas lié. Envoie /link <email> <password> pour te connecter."
    );
    return null;
  }
  return user;
}

async function getDefaultAccount(userId: string) {
  return prisma.socialAccount.findFirst({
    where: { userId, platform: "TWITTER", status: "ACTIVE" },
    orderBy: { createdAt: "asc" },
  });
}

// ── /start ──────────────────────────────────────────────────────────
bot.command("start", async (ctx) => {
  await ctx.reply(
    `AutomateFLC Bot

Commandes :
/link <email> <password> — Lier ton compte
/tweet <texte> — Poster un tweet immédiatement
/schedule <JJ/MM HH:MM> <texte> — Programmer un tweet
/thread — Démarrer un thread (envoie tes tweets un par un)
/generate <sujet> — Générer des idées de tweets (IA)
/dm <@handle> <message> — Envoyer un DM
/queue — Voir la file d'attente
/accounts — Voir tes comptes connectés
/status — État du système

Ou envoie juste un message texte pour créer un tweet directement.
Envoie une photo avec légende pour un tweet avec image.`
  );
});

// ── /link ───────────────────────────────────────────────────────────
bot.command("link", async (ctx) => {
  const args = ctx.match?.split(" ") ?? [];
  if (args.length < 2) {
    await ctx.reply("Usage: /link <email> <password>");
    return;
  }
  const [email, password] = args;
  const argon2 = await import("argon2");
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    await ctx.reply("Email non trouvé. Crée d'abord un compte sur l'interface web.");
    return;
  }
  const ok = await argon2.verify(user.passwordHash, password);
  if (!ok) {
    await ctx.reply("Mot de passe incorrect.");
    return;
  }
  await prisma.user.update({
    where: { id: user.id },
    data: { telegramId: String(ctx.from!.id) },
  });
  await ctx.reply(`Compte lié ! Bienvenue ${user.name ?? user.email}.`);
});

// ── /tweet ──────────────────────────────────────────────────────────
bot.command("tweet", async (ctx) => {
  const user = await getUser(ctx);
  if (!user) return;
  const text = ctx.match?.trim();
  if (!text) {
    await ctx.reply("Usage: /tweet <ton texte ici>");
    return;
  }
  if (text.length > 280) {
    await ctx.reply(`Trop long (${text.length}/280). Raccourcis ton tweet.`);
    return;
  }
  const account = await getDefaultAccount(user.id);
  if (!account) {
    await ctx.reply("Aucun compte X connecté. Va sur l'interface web pour en ajouter un.");
    return;
  }
  try {
    const post = await createPost({
      userId: user.id,
      accountId: account.id,
      kind: "SINGLE",
      items: [{ text }],
    });
    await ctx.reply(
      `Tweet en file d'attente.\nCompte: @${account.handle}\nStatut: ${post.status}\nID: ${post.id}`
    );
  } catch (e) {
    await ctx.reply(`Erreur: ${(e as Error).message}`);
  }
});

// ── /schedule ───────────────────────────────────────────────────────
bot.command("schedule", async (ctx) => {
  const user = await getUser(ctx);
  if (!user) return;
  const match = ctx.match?.match(/^(\d{1,2}\/\d{1,2}\s+\d{1,2}:\d{2})\s+(.+)$/s);
  if (!match) {
    await ctx.reply("Usage: /schedule 25/04 14:30 Mon tweet ici\nFormat: JJ/MM HH:MM texte");
    return;
  }
  const [, dateStr, text] = match;
  if (text.length > 280) {
    await ctx.reply(`Trop long (${text.length}/280).`);
    return;
  }
  const [dayMonth, time] = dateStr.split(/\s+/);
  const [day, month] = dayMonth.split("/").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const now = new Date();
  const year = now.getFullYear();
  const scheduledAt = new Date(year, month - 1, day, hour, minute);
  if (scheduledAt < now) scheduledAt.setFullYear(year + 1);

  const account = await getDefaultAccount(user.id);
  if (!account) {
    await ctx.reply("Aucun compte X connecté.");
    return;
  }
  try {
    const post = await createPost({
      userId: user.id,
      accountId: account.id,
      kind: "SINGLE",
      items: [{ text }],
      scheduledAt,
    });
    await ctx.reply(
      `Tweet programmé pour ${scheduledAt.toLocaleString("fr-FR")}.\nCompte: @${account.handle}\nID: ${post.id}`
    );
  } catch (e) {
    await ctx.reply(`Erreur: ${(e as Error).message}`);
  }
});

// ── /thread ─────────────────────────────────────────────────────────
const threadSessions = new Map<string, string[]>();

bot.command("thread", async (ctx) => {
  const user = await getUser(ctx);
  if (!user) return;
  const key = String(ctx.from!.id);
  threadSessions.set(key, []);
  await ctx.reply(
    "Mode thread activé. Envoie tes tweets un par un (max 280 chars chacun).\n/done pour publier le thread.\n/cancel pour annuler."
  );
});

bot.command("done", async (ctx) => {
  const user = await getUser(ctx);
  if (!user) return;
  const key = String(ctx.from!.id);
  const items = threadSessions.get(key);
  if (!items || items.length === 0) {
    await ctx.reply("Aucun thread en cours. Utilise /thread pour démarrer.");
    return;
  }
  const account = await getDefaultAccount(user.id);
  if (!account) {
    await ctx.reply("Aucun compte X connecté.");
    return;
  }
  try {
    const post = await createPost({
      userId: user.id,
      accountId: account.id,
      kind: "THREAD",
      items: items.map((t) => ({ text: t })),
    });
    threadSessions.delete(key);
    await ctx.reply(
      `Thread de ${items.length} tweets en file d'attente.\nCompte: @${account.handle}\nID: ${post.id}`
    );
  } catch (e) {
    await ctx.reply(`Erreur: ${(e as Error).message}`);
  }
});

bot.command("cancel", async (ctx) => {
  const key = String(ctx.from!.id);
  if (threadSessions.has(key)) {
    threadSessions.delete(key);
    await ctx.reply("Thread annulé.");
  } else {
    await ctx.reply("Rien à annuler.");
  }
});

// ── /generate ───────────────────────────────────────────────────────
bot.command("generate", async (ctx) => {
  const user = await getUser(ctx);
  if (!user) return;
  const topic = ctx.match?.trim();
  if (!topic) {
    await ctx.reply("Usage: /generate <sujet>\nEx: /generate pourquoi le design system est sous-estimé");
    return;
  }
  await ctx.reply("Génération en cours...");
  try {
    const tweets = await generateTweets({ topic, tone: "punchy", format: "single", language: "fr" });
    const keyboard = new InlineKeyboard();
    let msg = "Voici 5 idées :\n\n";
    tweets.forEach((t, i) => {
      msg += `${i + 1}. ${t}\n\n`;
      keyboard.text(`Poster #${i + 1}`, `post_gen_${i}`).row();
    });

    // Store generated tweets temporarily
    const genKey = `gen_${ctx.from!.id}`;
    threadSessions.set(genKey, tweets);

    await ctx.reply(msg, { reply_markup: keyboard });
  } catch (e) {
    await ctx.reply(`Erreur IA: ${(e as Error).message}`);
  }
});

bot.callbackQuery(/^post_gen_(\d+)$/, async (ctx) => {
  const user = await getUser(ctx);
  if (!user) return;
  const index = parseInt(ctx.match![1]);
  const genKey = `gen_${ctx.from!.id}`;
  const tweets = threadSessions.get(genKey);
  if (!tweets || !tweets[index]) {
    await ctx.answerCallbackQuery("Tweets expirés. Regénère avec /generate.");
    return;
  }
  const account = await getDefaultAccount(user.id);
  if (!account) {
    await ctx.answerCallbackQuery("Aucun compte X connecté.");
    return;
  }
  try {
    await createPost({
      userId: user.id,
      accountId: account.id,
      kind: "SINGLE",
      items: [{ text: tweets[index] }],
    });
    await ctx.answerCallbackQuery("Tweet en file d'attente !");
    await ctx.reply(`Tweet #${index + 1} envoyé en file d'attente.`);
  } catch (e) {
    await ctx.answerCallbackQuery(`Erreur: ${(e as Error).message}`);
  }
});

// ── /dm ─────────────────────────────────────────────────────────────
bot.command("dm", async (ctx) => {
  const user = await getUser(ctx);
  if (!user) return;
  const match = ctx.match?.match(/^@?(\w+)\s+(.+)$/s);
  if (!match) {
    await ctx.reply("Usage: /dm @handle ton message ici");
    return;
  }
  const [, handle, text] = match;
  const account = await getDefaultAccount(user.id);
  if (!account) {
    await ctx.reply("Aucun compte X connecté.");
    return;
  }
  try {
    await queueDm({
      userId: user.id,
      accountId: account.id,
      toHandle: handle,
      text,
    });
    await ctx.reply(`DM en file d'envoi vers @${handle}.`);
  } catch (e) {
    await ctx.reply(`Erreur: ${(e as Error).message}`);
  }
});

// ── /queue ──────────────────────────────────────────────────────────
bot.command("queue", async (ctx) => {
  const user = await getUser(ctx);
  if (!user) return;
  const posts = await prisma.post.findMany({
    where: { userId: user.id },
    include: { items: { orderBy: { order: "asc" }, take: 1 }, account: true },
    orderBy: { createdAt: "desc" },
    take: 10,
  });
  if (posts.length === 0) {
    await ctx.reply("File d'attente vide.");
    return;
  }
  let msg = "Derniers posts :\n\n";
  for (const p of posts) {
    const preview = p.items[0]?.text.slice(0, 60) ?? "...";
    const icon = p.status === "POSTED" ? "+" : p.status === "FAILED" ? "x" : p.status === "SCHEDULED" ? "~" : "-";
    msg += `[${icon}] ${p.status} | @${p.account.handle}\n${preview}...\n\n`;
  }
  await ctx.reply(msg);
});

// ── /accounts ───────────────────────────────────────────────────────
bot.command("accounts", async (ctx) => {
  const user = await getUser(ctx);
  if (!user) return;
  const accounts = await prisma.socialAccount.findMany({
    where: { userId: user.id },
    select: { platform: true, handle: true, status: true },
  });
  if (accounts.length === 0) {
    await ctx.reply("Aucun compte connecté. Utilise l'interface web pour en ajouter.");
    return;
  }
  let msg = "Comptes :\n\n";
  for (const a of accounts) {
    msg += `${a.platform} | @${a.handle} | ${a.status}\n`;
  }
  await ctx.reply(msg);
});

// ── /status ─────────────────────────────────────────────────────────
bot.command("status", async (ctx) => {
  const userCount = await prisma.user.count();
  const postCount = await prisma.post.count();
  const postedCount = await prisma.post.count({ where: { status: "POSTED" } });
  const failedCount = await prisma.post.count({ where: { status: "FAILED" } });
  const accountCount = await prisma.socialAccount.count();

  await ctx.reply(
    `Statut AutomateFLC :
Utilisateurs: ${userCount}
Comptes X: ${accountCount}
Posts total: ${postCount}
Publiés: ${postedCount}
Échecs: ${failedCount}`
  );
});

// ── Message texte simple → tweet direct ─────────────────────────────
bot.on("message:text", async (ctx) => {
  // Ignore si c'est une commande
  if (ctx.message.text.startsWith("/")) return;

  const key = String(ctx.from.id);

  // Mode thread : ajouter au thread en cours
  if (threadSessions.has(key) && !threadSessions.get(key)!.toString().startsWith("gen_")) {
    const items = threadSessions.get(key)!;
    if (ctx.message.text.length > 280) {
      await ctx.reply(`Trop long (${ctx.message.text.length}/280). Raccourcis.`);
      return;
    }
    items.push(ctx.message.text);
    await ctx.reply(`Tweet ${items.length} ajouté au thread. /done pour publier, /cancel pour annuler.`);
    return;
  }

  // Mode normal : tweet direct
  const user = await getUser(ctx);
  if (!user) return;

  const text = ctx.message.text;
  if (text.length > 280) {
    await ctx.reply(`Trop long (${text.length}/280). Raccourcis ou utilise /thread.`);
    return;
  }

  const account = await getDefaultAccount(user.id);
  if (!account) {
    await ctx.reply("Aucun compte X connecté.");
    return;
  }

  const keyboard = new InlineKeyboard()
    .text("Poster maintenant", `confirm_tweet`)
    .text("Annuler", `cancel_tweet`);

  // Store the tweet text temporarily
  threadSessions.set(`pending_${ctx.from.id}`, [text]);

  await ctx.reply(`Tweet :\n\n"${text}"\n\n(${text.length}/280)`, { reply_markup: keyboard });
});

bot.callbackQuery("confirm_tweet", async (ctx) => {
  const user = await getUser(ctx);
  if (!user) return;
  const pending = threadSessions.get(`pending_${ctx.from!.id}`);
  if (!pending?.[0]) {
    await ctx.answerCallbackQuery("Tweet expiré.");
    return;
  }
  const account = await getDefaultAccount(user.id);
  if (!account) {
    await ctx.answerCallbackQuery("Aucun compte X.");
    return;
  }
  try {
    await createPost({
      userId: user.id,
      accountId: account.id,
      kind: "SINGLE",
      items: [{ text: pending[0] }],
    });
    threadSessions.delete(`pending_${ctx.from!.id}`);
    await ctx.answerCallbackQuery("En file d'attente !");
    await ctx.editMessageText(`Tweet en file d'attente :\n\n"${pending[0]}"`);
  } catch (e) {
    await ctx.answerCallbackQuery(`Erreur: ${(e as Error).message}`);
  }
});

bot.callbackQuery("cancel_tweet", async (ctx) => {
  threadSessions.delete(`pending_${ctx.from!.id}`);
  await ctx.answerCallbackQuery("Annulé.");
  await ctx.editMessageText("Tweet annulé.");
});

// ── Photo avec légende → tweet avec image ───────────────────────────
bot.on("message:photo", async (ctx) => {
  const user = await getUser(ctx);
  if (!user) return;
  const caption = ctx.message.caption ?? "";
  if (caption.length > 280) {
    await ctx.reply(`Légende trop longue (${caption.length}/280).`);
    return;
  }
  const account = await getDefaultAccount(user.id);
  if (!account) {
    await ctx.reply("Aucun compte X connecté.");
    return;
  }

  try {
    // Download photo
    const photo = ctx.message.photo[ctx.message.photo.length - 1];
    const file = await ctx.api.getFile(photo.file_id);
    const url = `https://api.telegram.org/file/bot${env.TELEGRAM_BOT_TOKEN}/${file.file_path}`;
    const resp = await fetch(url);
    const buf = Buffer.from(await resp.arrayBuffer());

    const uploadDir = env.UPLOAD_DIR;
    await fs.mkdir(uploadDir, { recursive: true });
    const ext = path.extname(file.file_path ?? ".jpg");
    const filename = `${nanoid()}${ext}`;
    const dest = path.join(uploadDir, filename);
    await fs.writeFile(dest, buf);

    const asset = await prisma.mediaAsset.create({
      data: {
        userId: user.id,
        filename,
        path: dest,
        mimeType: "image/jpeg",
        size: buf.length,
        kind: "image",
      },
    });

    const post = await createPost({
      userId: user.id,
      accountId: account.id,
      kind: "SINGLE",
      items: [{ text: caption || ".", mediaIds: [asset.id] }],
    });
    await ctx.reply(`Tweet + image en file d'attente.\nID: ${post.id}`);
  } catch (e) {
    await ctx.reply(`Erreur: ${(e as Error).message}`);
  }
});

// ── Error handler ───────────────────────────────────────────────────
bot.catch((err) => {
  logger.error("[telegram-bot] Error:", err.message);
});

// ── Start ───────────────────────────────────────────────────────────
export async function startBot() {
  logger.info("[telegram-bot] Starting...");
  await bot.start({
    onStart: () => logger.info("[telegram-bot] Bot is running. Send /start to your bot."),
  });
}
