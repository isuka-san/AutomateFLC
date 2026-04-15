import { env } from "../config.js";
import type { AiProvider } from "./provider.js";
import { createAnthropicProvider } from "./anthropic.js";
import { createOpenAIProvider } from "./openai.js";
import { createOllamaProvider } from "./ollama.js";

let cached: AiProvider | null = null;

export function getAiProvider(): AiProvider {
  if (cached) return cached;

  switch (env.AI_PROVIDER) {
    case "ollama":
      cached = createOllamaProvider({
        baseUrl: env.OLLAMA_BASE_URL,
        model: env.OLLAMA_MODEL,
      });
      break;

    case "openai":
      if (!env.OPENAI_API_KEY && !env.OPENAI_BASE_URL.includes("localhost")) {
        throw new Error("OPENAI_API_KEY is required for provider=openai");
      }
      cached = createOpenAIProvider({
        apiKey: env.OPENAI_API_KEY || undefined,
        baseUrl: env.OPENAI_BASE_URL,
        model: env.OPENAI_MODEL,
      });
      break;

    case "anthropic":
      if (!env.ANTHROPIC_API_KEY) {
        throw new Error("ANTHROPIC_API_KEY is required for provider=anthropic");
      }
      cached = createAnthropicProvider({
        apiKey: env.ANTHROPIC_API_KEY,
        model: env.ANTHROPIC_MODEL,
      });
      break;

    default:
      throw new Error(`Unknown AI_PROVIDER: ${env.AI_PROVIDER}`);
  }

  return cached;
}

export { extractJson } from "./provider.js";
export type { AiProvider, ChatMessage, ChatOptions } from "./provider.js";
