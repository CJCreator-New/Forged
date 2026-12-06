import type { ZodType } from "zod";
import { loadTaskConfig, readModelsConfig as readModelsMap } from "../config";
import { UpstreamError } from "../http/errors";
import type { ModelsRoutingMap, TaskModelRoute } from "../schemas/models";
import { logStructured } from "../observability";
import { stripFences } from "./fences";

export type { ModelsRoutingMap, TaskModelRoute };

export interface Prompt {
  system?: string;
  user: string;
}

interface Usage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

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

interface TaskConfig {
  primary: string;
  fallback: string[];
}

const DEFAULT_TIMEOUT_MS = 45_000;
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const OPENAI_URL = "https://api.openai.com/v1/chat/completions";
const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_VERSION = "2023-06-01";
const ANTHROPIC_MAX_TOKENS = 4096;

class RetryableError extends Error {}

class SkipModelError extends Error {
  constructor(
    reason: string,
    readonly missingKey?: string,
  ) {
    super(reason);
  }
}

function requireKey(envKey: string): string {
  const key = process.env[envKey];
  if (!key) throw new SkipModelError(`${envKey} not set`, envKey);
  return key;
}

export function gatewayStatus(): { openrouter: boolean; anthropic: boolean; openai: boolean } {
  return {
    openrouter: Boolean(process.env.OPENROUTER_API_KEY),
    anthropic: Boolean(process.env.ANTHROPIC_API_KEY),
    openai: Boolean(process.env.OPENAI_API_KEY),
  };
}

export function readModelsConfig(): ModelsRoutingMap {
  return readModelsMap();
}

function loadTask(task: string): TaskConfig {
  return loadTaskConfig(task);
}

async function postJsonWithTimeout(
  url: string,
  headers: Record<string, string>,
  body: unknown,
  providerLabel: string,
  timeoutMs: number,
): Promise<unknown> {
  const controller = new AbortController();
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
      throw new RetryableError("network error or timeout");
    }

    if (res.status === 404) throw new SkipModelError("HTTP 404");
    if (res.status === 429 || res.status >= 500) {
      throw new RetryableError(`HTTP ${res.status}`);
    }
    if (!res.ok) throw new UpstreamError(`${providerLabel} returned HTTP ${res.status}`);

    try {
      return await res.json();
    } catch {
      throw new RetryableError("unreadable response body or timeout");
    }
  } finally {
    clearTimeout(timer);
  }
}

async function callChatCompletions(
  url: string,
  envKey: "OPENROUTER_API_KEY" | "OPENAI_API_KEY",
  providerLabel: string,
  modelId: string,
  prompt: Prompt,
  timeoutMs: number,
): Promise<{ text: string; usage: Usage }> {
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

async function callAnthropic(
  modelId: string,
  prompt: Prompt,
  timeoutMs: number,
): Promise<{ text: string; usage: Usage }> {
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
  )) as {
    content?: Array<{ type?: string; text?: string }>;
    usage?: { input_tokens?: number; output_tokens?: number };
  };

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

export async function callModel(
  task: string,
  prompt: Prompt,
  opts: { json?: boolean; timeoutMs?: number } = {},
): Promise<ModelResult> {
  const cfg = loadTask(task);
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
    const sep = entry.indexOf(":");
    const provider = sep >= 0 ? entry.slice(0, sep) : "";
    const modelId = sep >= 0 ? entry.slice(sep + 1) : entry;
    attempts.push(modelId);
    const attemptStart = Date.now();
    try {
      let out: { text: string; usage: Usage };
      if (provider === "openrouter") {
        out = await callChatCompletions(OPENROUTER_URL, "OPENROUTER_API_KEY", "OpenRouter", modelId, effective, timeoutMs);
      } else if (provider === "anthropic") {
        out = await callAnthropic(modelId, effective, timeoutMs);
      } else if (provider === "openai") {
        out = await callChatCompletions(OPENAI_URL, "OPENAI_API_KEY", "OpenAI", modelId, effective, timeoutMs);
      } else {
        throw new RetryableError(`unknown provider ${provider}`);
      }
      logStructured("gateway.attempt", {
        task,
        model: modelId,
        durationMs: Date.now() - attemptStart,
        tokens: out.usage.totalTokens,
        status: "ok",
      });
      return { text: out.text, model: modelId, usage: out.usage, attempts };
    } catch (err) {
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

export async function callJson<T>(task: string, prompt: Prompt, schema: ZodType<T>): Promise<JsonResult<T>> {
  let lastMessage = "unknown error";
  const attempts: string[] = [];
  for (let i = 0; i < 2; i++) {
    const res = await callModel(task, prompt, { json: true });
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
