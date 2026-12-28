import { callChatCompletions } from "./chat-completions";
import type { Prompt, ProviderReply } from "./transport";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

export function callOpenRouter(
  modelId: string,
  prompt: Prompt,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<ProviderReply> {
  return callChatCompletions(OPENROUTER_URL, "OPENROUTER_API_KEY", "OpenRouter", modelId, prompt, timeoutMs, signal);
}
