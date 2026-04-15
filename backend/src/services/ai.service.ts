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
