import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().default(4000),
  CORS_ORIGIN: z.string().default("http://localhost:3000"),

  DATABASE_URL: z.string(),
  REDIS_URL: z.string().default("redis://localhost:6379"),

  JWT_SECRET: z.string().min(16),
  JWT_EXPIRES_IN: z.string().default("7d"),

  ENCRYPTION_KEY: z.string().min(16),

  // ── AI provider selection ──────────────────────────────────────────────
  // "ollama"    → 100% local, free (default)
  // "openai"    → OpenAI-compatible API (OpenAI, Groq, Together, OpenRouter,
  //               Mistral, LM Studio, vLLM…) — set OPENAI_BASE_URL accordingly
  // "anthropic" → Anthropic Claude
  AI_PROVIDER: z.enum(["ollama", "openai", "anthropic"]).default("ollama"),

  // Ollama (local)
  OLLAMA_BASE_URL: z.string().default("http://localhost:11434"),
  OLLAMA_MODEL: z.string().default("qwen2.5:7b"),

  // OpenAI-compatible
  OPENAI_API_KEY: z.string().optional().default(""),
  OPENAI_BASE_URL: z.string().default("https://api.openai.com/v1"),
  OPENAI_MODEL: z.string().default("gpt-4o-mini"),

  // Anthropic
  ANTHROPIC_API_KEY: z.string().optional().default(""),
  ANTHROPIC_MODEL: z.string().default("claude-sonnet-4-6"),

  PLAYWRIGHT_HEADLESS: z
    .string()
    .default("true")
    .transform((v) => v === "true"),
  PLAYWRIGHT_USER_AGENT: z
    .string()
    .default(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
    ),

  UPLOAD_DIR: z.string().default("./uploads"),

  // Telegram bot
  TELEGRAM_BOT_TOKEN: z.string().optional().default(""),
});

export const env = schema.parse(process.env);
