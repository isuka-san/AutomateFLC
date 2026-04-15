import type { AiProvider, ChatMessage, ChatOptions } from "./provider.js";

/**
 * OpenAI-compatible chat provider. Works with:
 *   - OpenAI          → baseUrl = https://api.openai.com/v1
 *   - Groq            → https://api.groq.com/openai/v1
 *   - Together AI     → https://api.together.xyz/v1
 *   - OpenRouter      → https://openrouter.ai/api/v1
 *   - Mistral (legacy)→ https://api.mistral.ai/v1
 *   - vLLM / LM Studio→ http://localhost:1234/v1 (or whatever)
 *   - Any other OpenAI-compatible server
 */
export function createOpenAIProvider(opts: {
  apiKey?: string;
  baseUrl: string;
  model: string;
}): AiProvider {
  const url = opts.baseUrl.replace(/\/+$/, "") + "/chat/completions";

  return {
    name: "openai-compatible",
    async chat(req: ChatOptions): Promise<string> {
      const messages: ChatMessage[] = [];
      if (req.system) messages.push({ role: "system", content: req.system });
      messages.push(...req.messages);

      const body: Record<string, unknown> = {
        model: opts.model,
        messages,
        max_tokens: req.maxTokens ?? 1024,
        temperature: req.temperature ?? 0.7,
      };
      if (req.responseFormat === "json") {
        body.response_format = { type: "json_object" };
      }

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (opts.apiKey) headers.Authorization = `Bearer ${opts.apiKey}`;

      const resp = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });
      if (!resp.ok) {
        const text = await resp.text().catch(() => "");
        throw new Error(`OpenAI-compatible error ${resp.status}: ${text.slice(0, 300)}`);
      }
      const json = (await resp.json()) as {
        choices: { message: { content: string } }[];
      };
      return json.choices?.[0]?.message?.content ?? "";
    },
  };
}
