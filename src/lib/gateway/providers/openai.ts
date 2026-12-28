import { callChatCompletions } from "./chat-completions";
import type { Prompt, ProviderReply } from "./transport";

const OPENAI_URL = "https://api.openai.com/v1/chat/completions";

export function callOpenAI(
  modelId: string,
  prompt: Prompt,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<ProviderReply> {
  return callChatCompletions(OPENAI_URL, "OPENAI_API_KEY", "OpenAI", modelId, prompt, timeoutMs, signal);
}
