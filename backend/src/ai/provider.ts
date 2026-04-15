export type ChatRole = "system" | "user" | "assistant";

export type ChatMessage = { role: ChatRole; content: string };

export type ChatOptions = {
  system?: string;
  messages: ChatMessage[];
  maxTokens?: number;
  temperature?: number;
  // Hint to the provider that the reply should be JSON. We still parse
  // defensively (extract first {...}) since not all providers honor this.
  responseFormat?: "text" | "json";
};

export interface AiProvider {
  readonly name: string;
  chat(opts: ChatOptions): Promise<string>;
}

/**
 * Extract a JSON object from an LLM response. Handles:
 *  - pure JSON
 *  - JSON wrapped in ```json ... ``` fences
 *  - prose prefix/suffix around a single {...} block
 */
export function extractJson<T = unknown>(raw: string): T {
  const stripped = raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  try {
    return JSON.parse(stripped) as T;
  } catch {}
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("No JSON object in AI response: " + raw.slice(0, 200));
  return JSON.parse(match[0]) as T;
}
