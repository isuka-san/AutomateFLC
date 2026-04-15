import Anthropic from "@anthropic-ai/sdk";
import { env } from "../config.js";

const client = env.ANTHROPIC_API_KEY
  ? new Anthropic({ apiKey: env.ANTHROPIC_API_KEY })
  : null;

export type GenerateOptions = {
  topic: string;
  tone?: string;           // "punchy", "educational", "casual", "controversial"
  format?: "single" | "thread";
  length?: number;         // for thread, target item count
  language?: string;       // default "fr"
  audience?: string;
  extraInstructions?: string;
};

export async function generateTweets(opts: GenerateOptions): Promise<string[]> {
  if (!client) throw new Error("ANTHROPIC_API_KEY not configured");

  const language = opts.language ?? "fr";
  const format = opts.format ?? "single";
  const length = Math.min(Math.max(opts.length ?? 5, 2), 20);
  const tone = opts.tone ?? "punchy";

  const system = `Tu es un copywriter expert en Twitter/X. Tu écris dans un style ${tone}, en ${language}.
Règles strictes:
- Jamais de hashtags sauf si demandé explicitement.
- Jamais d'emojis surchargés (0 ou 1 max par tweet).
- Chaque tweet fait au maximum 270 caractères.
- Accroche forte en première ligne (hook).
- Pas d'auto-promo, pas de "follow me".
- Tu réponds UNIQUEMENT en JSON valide, sans markdown, avec la forme:
{"tweets": ["...", "..."]}`;

  const userMsg =
    format === "thread"
      ? `Sujet: ${opts.topic}\nAudience: ${opts.audience ?? "général"}\nGénère un thread de ${length} tweets. Le premier est un hook. Les suivants développent. Le dernier conclut / call-to-think.\n${opts.extraInstructions ?? ""}`
      : `Sujet: ${opts.topic}\nAudience: ${opts.audience ?? "général"}\nGénère 5 idées de tweets distincts (un seul tweet chacun).\n${opts.extraInstructions ?? ""}`;

  const resp = await client.messages.create({
    model: env.ANTHROPIC_MODEL,
    max_tokens: 2048,
    system,
    messages: [{ role: "user", content: userMsg }],
  });

  const text = resp.content
    .map((b) => (b.type === "text" ? b.text : ""))
    .join("\n")
    .trim();

  // Extract JSON object robustly
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("AI response not JSON: " + text.slice(0, 200));
  const parsed = JSON.parse(match[0]) as { tweets: string[] };
  if (!parsed.tweets || !Array.isArray(parsed.tweets))
    throw new Error("AI response missing tweets array");

  return parsed.tweets.map((t) => t.trim()).filter(Boolean);
}

// ──────────────────────────────────────────────────────────────────────────
// DM auto-reply: classify + generate reply
// ──────────────────────────────────────────────────────────────────────────

export type ClassifyReplyInput = {
  inboundText: string;
  peerHandle: string;
  peerName?: string;
  // Recent convo transcript (oldest → newest), excluding the current inbound
  history?: { role: "peer" | "me"; text: string }[];
  // Rule-provided context
  systemPrompt: string;
  clientSignals: string;
  examples?: { question: string; answer: string }[];
  // Language preference
  language?: string;
};

export type ClassifyReplyOutput = {
  isPotentialClient: boolean;
  confidence: number;        // 0..1
  shouldReply: boolean;
  reasoning: string;
  reply?: string;            // present if shouldReply
  tags: string[];
};

export async function classifyAndReply(
  input: ClassifyReplyInput
): Promise<ClassifyReplyOutput> {
  if (!client) throw new Error("ANTHROPIC_API_KEY not configured");

  const language = input.language ?? "fr";
  const history =
    input.history?.map((m) => `${m.role === "me" ? "Moi" : "Interlocuteur"}: ${m.text}`).join("\n") ?? "";
  const examples = (input.examples ?? [])
    .map((e, i) => `Ex.${i + 1}\nQ: ${e.question}\nR: ${e.answer}`)
    .join("\n\n");

  const system = `Tu es mon assistant DM. Tu analyses un message reçu en DM et tu décides (1) si l'expéditeur est un prospect pertinent selon mes critères, et (2) tu rédiges une réponse courte, naturelle, en ${language}, cohérente avec ma persona.

Ma persona / ton / instructions :
${input.systemPrompt}

Critères de "client potentiel" :
${input.clientSignals || "(aucun — juge par bon sens)"}

Règles :
- Réponse max ~500 caractères, style DM, pas de jargon.
- Zéro emoji (ou 1 max).
- N'invente pas d'offres précises si ce n'est pas dans les critères.
- Si le message est du spam, une insulte, du bruit, ou hors-sujet : shouldReply=false.
- Si le prospect semble juste curieux et non qualifié : shouldReply peut être true (réponse d'intérêt) mais isPotentialClient=false.
- Tu réponds UNIQUEMENT en JSON valide sans markdown, forme:
{"isPotentialClient": bool, "confidence": number, "shouldReply": bool, "reasoning": "...", "reply": "...", "tags": ["..."]}`;

  const userMsg = `Expéditeur: @${input.peerHandle}${input.peerName ? ` (${input.peerName})` : ""}
${history ? `\nHistorique récent:\n${history}\n` : ""}
Message reçu:
"""
${input.inboundText}
"""
${examples ? `\nExemples de réponses attendues:\n${examples}` : ""}`;

  const resp = await client.messages.create({
    model: env.ANTHROPIC_MODEL,
    max_tokens: 800,
    system,
    messages: [{ role: "user", content: userMsg }],
  });

  const text = resp.content
    .map((b) => (b.type === "text" ? b.text : ""))
    .join("\n")
    .trim();

  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("AI response not JSON: " + text.slice(0, 200));
  const parsed = JSON.parse(match[0]) as ClassifyReplyOutput;
  parsed.tags = parsed.tags ?? [];
  parsed.confidence = Math.max(0, Math.min(1, Number(parsed.confidence) || 0));
  return parsed;
}
