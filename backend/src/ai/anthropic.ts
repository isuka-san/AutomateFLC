import type { AiProvider, ChatOptions } from "./provider.js";

export function createAnthropicProvider(opts: {
  apiKey: string;
  model: string;
}): AiProvider {
  // Lazy import so the SDK is only required when AI_PROVIDER=anthropic.
  let clientPromise: Promise<any> | null = null;
  async function getClient() {
    if (!clientPromise) {
      clientPromise = import("@anthropic-ai/sdk").then((m) => {
        const Anthropic = (m as any).default ?? m;
        return new Anthropic({ apiKey: opts.apiKey });
      });
    }
    return clientPromise;
  }

  return {
    name: "anthropic",
    async chat(req: ChatOptions): Promise<string> {
      const client = await getClient();
      const resp = await client.messages.create({
        model: opts.model,
        max_tokens: req.maxTokens ?? 1024,
        temperature: req.temperature,
        system: req.system,
        messages: req.messages
          .filter((m) => m.role !== "system")
          .map((m) => ({
            role: m.role === "assistant" ? "assistant" : "user",
            content: m.content,
          })),
      });
      return resp.content
        .map((b: any) => (b.type === "text" ? b.text : ""))
        .join("\n")
        .trim();
    },
  };
}
