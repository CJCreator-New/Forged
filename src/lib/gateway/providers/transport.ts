import { throwIfAborted, UpstreamError } from "../../http/errors";

export interface Prompt {
  system?: string;
  user: string;
}

export interface Usage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface ProviderReply {
  text: string;
  usage: Usage;
}

export type ProviderCall = (
  modelId: string,
  prompt: Prompt,
  timeoutMs: number,
  signal?: AbortSignal,
) => Promise<ProviderReply>;

export class RetryableError extends Error {}

export class SkipModelError extends Error {
  constructor(
    reason: string,
    readonly missingKey?: string,
  ) {
    super(reason);
  }
}

export function requireKey(envKey: string): string {
  const key = process.env[envKey];
  if (!key) throw new SkipModelError(`${envKey} not set`, envKey);
  return key;
}

export async function postJsonWithTimeout(
  url: string,
  headers: Record<string, string>,
  body: unknown,
  providerLabel: string,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<unknown> {
  throwIfAborted(signal);
  const controller = new AbortController();
  const onAbort = () => controller.abort(signal?.reason);
  if (signal) signal.addEventListener("abort", onAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let res: Response;
    try {
      res = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch {
      throwIfAborted(signal);
      throw new RetryableError("network error or timeout");
    }

    if (res.status === 404) throw new SkipModelError("HTTP 404");
    if (res.status === 408 || res.status === 429 || res.status >= 500) {
      throw new RetryableError(`HTTP ${res.status}`);
    }
    if (!res.ok) throw new UpstreamError(`${providerLabel} returned HTTP ${res.status}`);

    try {
      return await res.json();
    } catch {
      throwIfAborted(signal);
      throw new RetryableError("unreadable response body or timeout");
    }
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener("abort", onAbort);
  }
}
