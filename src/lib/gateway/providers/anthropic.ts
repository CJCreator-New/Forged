import { postJsonWithTimeout, requireKey, RetryableError, type Prompt, type ProviderReply } from "./transport";

const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_VERSION = "2023-06-01";
const ANTHROPIC_MAX_TOKENS = 4096;

export async function callAnthropic(
  modelId: string,
  prompt: Prompt,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<ProviderReply> {
  const key = requireKey("ANTHROPIC_API_KEY");

  const data = (await postJsonWithTimeout(
    ANTHROPIC_URL,
    {
      "x-api-key": key,
      "anthropic-version": ANTHROPIC_VERSION,
      "Content-Type": "application/json",
    },
    {
      model: modelId,
      max_tokens: ANTHROPIC_MAX_TOKENS,
      ...(prompt.system ? { system: prompt.system } : {}),
      messages: [{ role: "user", content: prompt.user }],
    },
    "Anthropic",
    timeoutMs,
    signal,
  )) as {
    content?: Array<{ type?: string; text?: string }>;
    stop_reason?: string | null;
    usage?: { input_tokens?: number; output_tokens?: number };
  };

  if (data.stop_reason === "max_tokens" || data.stop_reason === "model_context_window_exceeded") {
    throw new RetryableError(`truncated response (stop_reason: ${data.stop_reason})`);
  }
  const text = data.content?.find((part) => part.type === "text" && typeof part.text === "string")?.text;
  if (!text) throw new RetryableError("empty response");
  const inTokens = data.usage?.input_tokens ?? 0;
  const outTokens = data.usage?.output_tokens ?? 0;
  return {
    text,
    usage: {
      promptTokens: inTokens,
      completionTokens: outTokens,
      totalTokens: inTokens + outTokens,
    },
  };
}
