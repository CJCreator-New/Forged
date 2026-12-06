import type { ZodType } from "zod";
import type { JsonResult, ModelResult, Prompt } from "../gateway";
import { lintPost, type LintResult } from "../linter";
import type { PostLength } from "../store/posts";
import { BODY_RANGES, UNIT, adaptSystem, humaniseUser, inRange, measure, type Platform } from "./prompts";
import { HumaniseSchema, keepsNumbers, stripFences } from "./shared";

export interface DraftDeps {
  callModel: (task: string, prompt: Prompt) => Promise<ModelResult>;
  callJson: <T>(task: string, prompt: Prompt, schema: ZodType<T>) => Promise<JsonResult<T>>;
  onModel?: (task: string, model: string) => void;
}

export interface DraftInput {
  platform: Platform;
  length: PostLength;
  voice: string;
  user: (retryNote?: string) => string;
  humanise: boolean;
  reviewRequired: boolean;
  softWarnings: boolean;
}

export interface DraftOutput {
  raw: string;
  body: string;
  humanised: boolean;
  model: string;
  attempts: string[];
  notes: string[];
  lint: LintResult;
}

export function lengthRetryNote(platform: Platform, length: PostLength, text: string): string {
  const [min, max] = BODY_RANGES[platform][length];
  return `Your previous attempt was ${measure(platform, text)} ${UNIT[platform]}. It must be ${min} to ${max} ${UNIT[platform]}.`;
}

export async function draftPost(input: DraftInput, deps: DraftDeps): Promise<DraftOutput> {
  const { platform, length } = input;
  const notes: string[] = [];
  const system = adaptSystem(platform, length, input.voice);

  let gen = await deps.callModel("adapt", { system, user: input.user() });
  deps.onModel?.("adapt", gen.model);
  let raw = stripFences(gen.text);
  const attempts = [...gen.attempts];
  if (!inRange(platform, length, raw)) {
    gen = await deps.callModel("adapt", { system, user: input.user(lengthRetryNote(platform, length, raw)) });
    deps.onModel?.("adapt", gen.model);
    raw = stripFences(gen.text);
    attempts.push(...gen.attempts);
    if (!inRange(platform, length, raw)) notes.push("length_miss");
  }

  let body = raw;
  let humanised = false;
  if (input.humanise) {
    try {
      const { data: h } = await deps.callJson("humanise", { user: humaniseUser(raw) }, HumaniseSchema);
      const rewrite = stripFences(h.rewrite);
      if (keepsNumbers(raw, rewrite)) {
        body = rewrite;
        humanised = true;
      } else {
        notes.push("humanise_failed");
      }
    } catch {
      notes.push("humanise_failed");
    }
  }

  const lint = lintPost({
    platform,
    body,
    length,
    reviewRequired: input.reviewRequired,
    softWarnings: input.softWarnings,
  });

  return { raw, body, humanised, model: gen.model, attempts, notes, lint };
}
