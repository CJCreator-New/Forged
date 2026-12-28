import type { ZodType } from "zod";
import { loadTaskConfig } from "../config";
import { isAbortError, throwIfAborted, UpstreamError } from "../http/errors";
import { logStructured } from "../observability";
import { stripFences } from "./fences";
import { callAnthropic } from "./providers/anthropic";
import { callOpenAI } from "./providers/openai";
import { callOpenRouter } from "./providers/openrouter";
import {
  RetryableError,
  SkipModelError,
  type Prompt,
  type ProviderCall,
  type ProviderReply,
  type Usage,
} from "./providers/transport";

export type { Prompt };

export interface JsonResult<T> {
  data: T;
  model: string;
  attempts: string[];
}

export interface ModelResult {
  text: string;
  model: string;
  usage: Usage;
  attempts: string[];
}

const DEFAULT_TIMEOUT_MS = 45_000;

const PROVIDERS = new Map<string, ProviderCall>([
  ["openrouter", callOpenRouter],
  ["anthropic", callAnthropic],
  ["openai", callOpenAI],
]);

export function gatewayStatus(): { openrouter: boolean; anthropic: boolean; openai: boolean } {
  return {
    openrouter: Boolean(process.env.OPENROUTER_API_KEY),
    anthropic: Boolean(process.env.ANTHROPIC_API_KEY),
    openai: Boolean(process.env.OPENAI_API_KEY),
  };
}

export async function callModel(
  task: string,
  prompt: Prompt,
  opts: { json?: boolean; timeoutMs?: number; signal?: AbortSignal } = {},
): Promise<ModelResult> {
  throwIfAborted(opts.signal);
  const cfg = loadTaskConfig(task);
  const list = [cfg.primary, ...cfg.fallback];
  const attempts: string[] = [];
  const missingKeys = new Set<string>();
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const effective: Prompt = opts.json
    ? {
        system: `${prompt.system ? prompt.system + "\n\n" : ""}Respond with valid JSON only. No prose, no code fences.`,
        user: prompt.user,
      }
    : prompt;

  for (const entry of list) {
    throwIfAborted(opts.signal);
    const sep = entry.indexOf(":");
    const provider = sep >= 0 ? entry.slice(0, sep) : "";
    const modelId = sep >= 0 ? entry.slice(sep + 1) : entry;
    attempts.push(modelId);
    const attemptStart = Date.now();
    try {
      const call = PROVIDERS.get(provider);
      if (!call) throw new RetryableError(`unknown provider ${provider}`);
      const out: ProviderReply = await call(modelId, effective, timeoutMs, opts.signal);
      logStructured("gateway.attempt", {
        task,
        model: modelId,
        durationMs: Date.now() - attemptStart,
        tokens: out.usage.totalTokens,
        status: "ok",
      });
      return { text: out.text, model: modelId, usage: out.usage, attempts };
    } catch (err) {
      if (isAbortError(err) || opts.signal?.aborted) {
        logStructured("gateway.attempt", {
          task,
          model: modelId,
          durationMs: Date.now() - attemptStart,
          status: "aborted",
        });
        if (isAbortError(err)) throw err;
        throwIfAborted(opts.signal);
      }
      if (err instanceof SkipModelError) {
        attempts[attempts.length - 1] = `${modelId} (skipped: ${err.message})`;
        if (err.missingKey) missingKeys.add(err.missingKey);
        logStructured("gateway.attempt", {
          task,
          model: modelId,
          durationMs: Date.now() - attemptStart,
          status: "skipped",
          reason: err.message,
        });
        continue;
      }
      if (err instanceof RetryableError) {
        logStructured("gateway.attempt", {
          task,
          model: modelId,
          durationMs: Date.now() - attemptStart,
          status: "failed",
          reason: err.message,
        });
        continue;
      }
      throw err;
    }
  }
  const missing = missingKeys.size > 0 ? ` Missing keys: ${[...missingKeys].join(", ")}.` : "";
  throw new UpstreamError(`All models failed for task "${task}".${missing} Tried: ${attempts.join(", ")}`);
}

export async function callJson<T>(
  task: string,
  prompt: Prompt,
  schema: ZodType<T>,
  opts: { signal?: AbortSignal } = {},
): Promise<JsonResult<T>> {
  let lastMessage = "unknown error";
  const attempts: string[] = [];
  for (let i = 0; i < 2; i++) {
    throwIfAborted(opts.signal);
    const res = await callModel(task, prompt, { json: true, signal: opts.signal });
    attempts.push(...res.attempts);
    let parsed: unknown;
    try {
      parsed = JSON.parse(stripFences(res.text));
    } catch {
      lastMessage = "Model output was not valid JSON";
      logStructured("gateway.json_error", { task, model: res.model, status: "bad_json" });
      continue;
    }
    const check = schema.safeParse(parsed);
    if (check.success) return { data: check.data, model: res.model, attempts };
    lastMessage = check.error.message;
    logStructured("gateway.json_error", { task, model: res.model, status: "schema_mismatch" });
  }
  throw new UpstreamError(`JSON validation failed after retry: ${lastMessage}`);
}
