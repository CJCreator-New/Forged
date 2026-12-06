import { postJsonWithTimeout, requireKey, RetryableError, type Prompt, type ProviderReply } from "./transport";

export async function callChatCompletions(
  url: string,
  envKey: "OPENROUTER_API_KEY" | "OPENAI_API_KEY",
  providerLabel: string,
  modelId: string,
  prompt: Prompt,
  timeoutMs: number,
): Promise<ProviderReply> {
  const key = requireKey(envKey);

  const messages: { role: string; content: string }[] = [];
  if (prompt.system) messages.push({ role: "system", content: prompt.system });
  messages.push({ role: "user", content: prompt.user });

  const data = (await postJsonWithTimeout(
    url,
    { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    { model: modelId, messages },
    providerLabel,
    timeoutMs,
  )) as {
    choices?: { message?: { content?: string | null } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
  };

  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new RetryableError("empty response");
  const u = data.usage ?? {};
  const inTokens = u.prompt_tokens ?? 0;
  const outTokens = u.completion_tokens ?? 0;
  return {
    text,
    usage: {
      promptTokens: inTokens,
      completionTokens: outTokens,
      totalTokens: u.total_tokens ?? inTokens + outTokens,
    },
  };
}
