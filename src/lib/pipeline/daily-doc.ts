import { lintPost, type LintInput, type LintResult } from "../linter";
import type { Platform } from "../store/daily";
import type { MarkdownDoc } from "../store/markdown";
import type { PostDoc, PostLength } from "../store/posts";
import { issueText, keepsNumbers } from "./text";

export type LintPayload = { hard: string[]; soft: string[] };

export type VariantItem = {
  variant_index: number;
  hook: string;
  body: string;
  lint: LintResult;
};

function validLengthOrUndefined(val: unknown): PostLength | undefined {
  if (val === "short" || val === "medium" || val === "long") return val;
  if (val === "standard") return "medium";
  return undefined;
}

function formatBody(text: string): string {
  return `\n${text}\n`;
}

export function lintPayload(lint: LintResult): LintPayload {
  return {
    hard: lint.hard.map(issueText),
    soft: lint.soft.map(issueText),
  };
}

function parseAnglesFromBody(body: string): Array<{ title?: unknown; format?: unknown }> {
  const match = body.match(/```json\s*([\s\S]*?)\s*```/i);
  if (!match) return [];
  try {
    const parsed = JSON.parse(match[1]);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function updateYourPickSection(body: string, angleTitle: string): string {
  const pickBlock = `## Your pick\n\n${angleTitle}\n`;
  if (/^## Your pick\b[\s\S]*$/m.test(body)) {
    return body.replace(/^## Your pick\b[\s\S]*$/m, pickBlock);
  }
  const trimmed = body.trimEnd();
  return `${trimmed}\n\n${pickBlock}`;
}

export function angleFormat(body: string, angleTitle: string): "text" | "carousel" {
  const matched = parseAnglesFromBody(body).find((a) => typeof a?.title === "string" && a.title.trim() === angleTitle);
  return matched?.format === "carousel" ? "carousel" : "text";
}

export function pickTopic(doc: MarkdownDoc, angleTitle: string): string {
  return typeof doc.data.topic === "string" && doc.data.topic.trim() ? doc.data.topic.trim() : angleTitle;
}

function resetReview(doc: PostDoc): void {
  if (doc.data.status !== undefined && doc.data.status !== "draft") doc.data.status = "draft";
}

export function postLintInput(platform: Platform, body: string, doc: PostDoc, softWarnings: boolean): LintInput {
  return {
    platform,
    body,
    length: validLengthOrUndefined(doc.data.length),
    reviewRequired: Boolean(doc.data.review_required),
    softWarnings,
  };
}

export function applyVariantChoice(post: PostDoc, chosen: PostDoc, index: number): void {
  post.body = formatBody(chosen.body.trim());
  if (chosen.data.lint !== undefined) {
    post.data.lint = chosen.data.lint;
  }
  if (typeof chosen.data.model === "string" && chosen.data.model.trim()) {
    post.data.model = chosen.data.model;
  }
  post.data.variant_index = index;
  resetReview(post);
}

export function applyBodyEdit(post: PostDoc, body: string): void {
  post.body = formatBody(body.trim());
  delete post.data.variant_index;
  resetReview(post);
}

export function applyHumanised(post: PostDoc, rewrite: string, lint: LintResult): void {
  post.body = formatBody(rewrite);
  post.data.humanised = true;
  delete post.data.variant_index;
  resetReview(post);
  post.data.lint = lintPayload(lint);
}

export function applyRegenerated(
  post: PostDoc,
  out: { length: PostLength; model: string; humanised: boolean; lint: LintResult; body: string },
): void {
  post.data.length = out.length;
  post.data.model = out.model;
  post.data.humanised = out.humanised;
  post.data.lint = lintPayload(out.lint);
  post.body = formatBody(out.body);
  delete post.data.variant_index;
  resetReview(post);
}

export function rawDoc(date: string, platform: Platform, text: string): MarkdownDoc {
  return {
    data: { id: `${date}-${platform}-raw`, platform, humanised: false },
    body: formatBody(text),
  };
}

export function originalDoc(date: string, platform: Platform, text: string): MarkdownDoc {
  return { data: { id: `${date}-${platform}-original`, platform }, body: formatBody(text) };
}

export function previousPath(dir: string, platform: Platform, length: PostLength, stamp?: string): string {
  return stamp ? `${dir}/raw/${platform}-prev-${length}-${stamp}.md` : `${dir}/raw/${platform}-prev-${length}.md`;
}

export function previousDoc(
  date: string,
  platform: Platform,
  length: PostLength,
  existing: PostDoc,
  savedAt: string,
  stamp?: string,
): MarkdownDoc {
  return {
    data: {
      id: stamp ? `${date}-${platform}-prev-${length}-${stamp}` : `${date}-${platform}-prev-${length}`,
      platform,
      length: validLengthOrUndefined(existing.data.length) ?? "medium",
      saved_at: savedAt,
    },
    body: formatBody(existing.body.trim()),
  };
}

export function regenerateTopicAngle(
  input: { topic?: string; angle?: string },
  existing: PostDoc | null,
): { topic: string; angle: string } {
  const topic =
    (input.topic?.trim() || (typeof existing?.data.topic === "string" ? existing.data.topic.trim() : "")) ?? "";
  const angle =
    (input.angle?.trim() || (typeof existing?.data.angle === "string" ? existing.data.angle.trim() : "")) ?? "";
  return { topic, angle };
}

export type VariantContext = {
  length: PostLength | undefined;
  reviewRequired: boolean;
  topic: string;
  angle: string;
  model: string;
  humanised: boolean;
};

export function variantContext(
  input: { length?: PostLength; topic?: string; angle?: string },
  existing: PostDoc | null,
): VariantContext {
  return {
    length: input.length ?? validLengthOrUndefined(existing?.data.length),
    reviewRequired: Boolean(existing?.data.review_required ?? false),
    topic: input.topic ?? (typeof existing?.data.topic === "string" ? existing.data.topic : ""),
    angle: input.angle ?? (typeof existing?.data.angle === "string" ? existing.data.angle : ""),
    model: typeof existing?.data.model === "string" ? existing.data.model : "variants",
    humanised: Boolean(existing?.data.humanised ?? false),
  };
}

export function selectVariants(
  body: string,
  candidates: Array<{ variant_index: number; hook: string; body: string }>,
  n: number,
  opts: { platform: Platform; length?: PostLength; reviewRequired: boolean; softWarnings: boolean },
): VariantItem[] {
  const sorted = [...candidates].sort((a, b) => a.variant_index - b.variant_index).slice(0, n);
  const variants: VariantItem[] = [];
  for (const item of sorted) {
    if (!keepsNumbers(body, item.body)) continue;
    const idx = variants.length + 1;
    const lint = lintPost({
      platform: opts.platform,
      body: item.body,
      hook: item.hook,
      ...(opts.length ? { length: opts.length } : {}),
      reviewRequired: opts.reviewRequired,
      softWarnings: opts.softWarnings,
    });
    variants.push({ variant_index: idx, hook: item.hook, body: item.body, lint });
  }
  return variants;
}
