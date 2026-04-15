import type { AiProvider, ChatOptions } from "./provider.js";

/**
 * Ollama chat provider. Fully local, free.
 *   - Install: https://ollama.com
 *   - Pull a model: `ollama pull llama3.1` (or qwen2.5, mistral, etc.)
 *   - Default URL: http://localhost:11434
 */
export function createOllamaProvider(opts: {
  baseUrl: string;
  model: string;
}): AiProvider {
  const url = opts.baseUrl.replace(/\/+$/, "") + "/api/chat";

  return {
    name: "ollama",
    async chat(req: ChatOptions): Promise<string> {
      const messages = [];
      if (req.system) messages.push({ role: "system", content: req.system });
      messages.push(...req.messages);

      const body: Record<string, unknown> = {
        model: opts.model,
        messages,
        stream: false,
        options: {
          temperature: req.temperature ?? 0.7,
          // Ollama uses num_predict (not max_tokens)
          num_predict: req.maxTokens ?? 1024,
        },
      };
      if (req.responseFormat === "json") {
        body.format = "json"; // forces structured JSON output
      }

      const resp = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!resp.ok) {
        const text = await resp.text().catch(() => "");
        throw new Error(`Ollama error ${resp.status}: ${text.slice(0, 300)}`);
      }
      const json = (await resp.json()) as {
        message?: { content?: string };
      };
      return json.message?.content ?? "";
    },
  };
}
