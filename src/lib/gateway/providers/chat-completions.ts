import { postJsonWithTimeout, requireKey, RetryableError, type Prompt, type ProviderReply } from "./transport";

export async function callChatCompletions(
  url: string,
  envKey: "OPENROUTER_API_KEY" | "OPENAI_API_KEY",
  providerLabel: string,
  modelId: string,
  prompt: Prompt,
  timeoutMs: number,
  signal?: AbortSignal,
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
    signal,
  )) as {
    choices?: { message?: { content?: string | null }; finish_reason?: string | null }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
  };

  const choice = data.choices?.[0];
  if (choice?.finish_reason === "length" || choice?.finish_reason === "max_tokens") {
    throw new RetryableError(`truncated response (finish_reason: ${choice.finish_reason})`);
  }
  const text = choice?.message?.content;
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
