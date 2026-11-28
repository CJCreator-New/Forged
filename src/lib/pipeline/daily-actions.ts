import { promises as fs } from "node:fs";
import { z } from "zod";
import { humanise, linterSoftWarnings, variants as variantsFlag } from "../features/flags";
import { callJson, callModel } from "../gateway";
import { lintPost, type Issue, type LintResult } from "../linter";
import {
  PLATFORMS,
  assertDate,
  assertPlatform,
  assertSlug,
  assertVariantIndex,
  dailyDir,
  ideaPath,
  postPath,
  rawPath,
  variantPath,
  type Platform,
} from "../store/daily";
import { readIdeas } from "../store/ideas";
import { readMarkdown, writeMarkdown, type MarkdownDoc } from "../store/markdown";
import { resolveContentPath } from "../store/paths";
import { readPost, savePost, saveVariant, type PostLength } from "../store/posts";
import { draftDaily, type PlatformResult } from "./index";
import {
  BODY_RANGES,
  NO_VOICE,
  UNIT,
  adaptSystem,
  adaptUser,
  humaniseUser,
  inRange,
  measure,
  variantsUser,
} from "./prompts";

export class ValidationError extends Error {}
export class NotFoundError extends Error {}
export class ConflictError extends Error {}

export const HumaniseSchema = z.object({
  rewrite: z.string().min(1),
  changes: z.array(z.string()),
});

export const VariantsSchema = z.array(
  z.object({
    variant_index: z.number().int(),
    hook: z.string(),
    body: z.string().min(1),
  }),
);

export function stripFences(text: string): string {
  const t = text.trim();
  const m = t.match(/^```[a-z]*\s*\n?([\s\S]*?)\n?```$/i);
  return (m ? m[1] : t).trim();
}

export function numbersIn(text: string): string[] {
  return (text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => n.replace(/,/g, "").replace(/\.$/, ""));
}

/** True when every number in `raw` still appears in `next`. */
export function keepsNumbers(raw: string, next: string): boolean {
  const have = new Set(numbersIn(next));
  return numbersIn(raw).every((n) => have.has(n));
}

export function normalizeLength(val: unknown): PostLength {
  if (val === "standard" || val === "medium") return "medium";
  if (val === "short" || val === "long") return val;
  throw new ValidationError("Length must be short, medium, standard, or long.");
}

function validLengthOrUndefined(val: unknown): PostLength | undefined {
  if (val === "short" || val === "medium" || val === "long") return val;
  if (val === "standard") return "medium";
  return undefined;
}

function issueText(i: Issue): string {
  return `${i.id}: ${i.message}`;
}

function isEnoent(err: unknown): boolean {
  return (err as NodeJS.ErrnoException | null)?.code === "ENOENT";
}

async function fileExists(rel: string): Promise<boolean> {
  try {
    await fs.access(resolveContentPath(rel));
    return true;
  } catch {
    return false;
  }
}

async function readVoiceOrFallback(voiceFile = "voice.md"): Promise<string> {
  try {
    const text = await fs.readFile(resolveContentPath(voiceFile), "utf8");
    return text.trim() === "" ? NO_VOICE : text;
  } catch (err) {
    if (isEnoent(err)) return NO_VOICE;
    throw err;
  }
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

function updateYourPickSection(body: string, angleTitle: string): string {
  const pickBlock = `## Your pick\n\n${angleTitle}\n`;
  if (/^## Your pick\b[\s\S]*$/m.test(body)) {
    return body.replace(/^## Your pick\b[\s\S]*$/m, pickBlock);
  }
  const trimmed = body.trimEnd();
  return `${trimmed}\n\n${pickBlock}`;
}

export type HydratedDraftResult = PlatformResult & {
  body: string;
  rawBody: string | null;
};

export async function pickIdeaAngle(input: {
  date: unknown;
  slug: unknown;
  angleTitle: unknown;
  draft?: unknown;
  platforms?: unknown;
  voiceFile?: unknown;
}): Promise<{
  ok: true;
  path: string;
  picked: string;
  format: "text" | "carousel";
  draftResults?: HydratedDraftResult[];
}> {
  let date: string;
  let slug: string;
  try {
    date = assertDate(input.date);
    slug = assertSlug(input.slug);
  } catch (err) {
    throw new ValidationError(err instanceof Error ? err.message : "Invalid date or slug.");
  }

  if (typeof input.angleTitle !== "string" || input.angleTitle.trim() === "" || input.angleTitle.length > 1000) {
    throw new ValidationError("angleTitle is required and must be under 1000 characters.");
  }
  const angleTitle = input.angleTitle.trim();

  if (input.draft !== undefined && typeof input.draft !== "boolean") {
    throw new ValidationError("draft must be a boolean.");
  }

  let platforms: Platform[] | undefined;
  if (input.platforms !== undefined) {
    if (!Array.isArray(input.platforms) || input.platforms.length === 0) {
      throw new ValidationError("platforms must be a non-empty array.");
    }
    try {
      platforms = input.platforms.map((p) => assertPlatform(p));
    } catch (err) {
      throw new ValidationError(err instanceof Error ? err.message : "Invalid platform.");
    }
  }

  if (input.voiceFile !== undefined && (typeof input.voiceFile !== "string" || input.voiceFile.trim() === "")) {
    throw new ValidationError("voiceFile must be a non-empty string.");
  }

  const relIdea = ideaPath(date, slug);
  let doc: MarkdownDoc;
  try {
    doc = await readIdeas(date, slug);
  } catch (err) {
    if (isEnoent(err)) throw new NotFoundError("Ideas file not found.");
    throw err;
  }

  doc.data.picked = angleTitle;
  doc.body = updateYourPickSection(doc.body, angleTitle);
  await writeMarkdown(relIdea, doc);

  const angles = parseAnglesFromBody(doc.body);
  const matched = angles.find((a) => typeof a?.title === "string" && a.title.trim() === angleTitle);
  const angleFormat: "text" | "carousel" = matched?.format === "carousel" ? "carousel" : "text";

  if (input.draft !== true) {
    return { ok: true, path: relIdea, picked: angleTitle, format: angleFormat };
  }

  if (angleFormat === "carousel") {
    return { ok: true, path: relIdea, picked: angleTitle, format: "carousel" };
  }

  const topic = typeof doc.data.topic === "string" && doc.data.topic.trim() ? doc.data.topic.trim() : angleTitle;
  let draftOut;
  try {
    draftOut = await draftDaily({
      date,
      topic,
      angle: angleTitle,
      format: "text",
      ...(platforms ? { platforms } : {}),
      ...(typeof input.voiceFile === "string" ? { voiceFile: input.voiceFile.trim() } : {}),
    });
  } catch (err) {
    if (err instanceof Error && /already exists/i.test(err.message)) {
      throw new ConflictError("Drafts for this date already exist. Nothing was overwritten.");
    }
    throw err;
  }

  const draftResults: HydratedDraftResult[] = await Promise.all(
    draftOut.results.map(async (r) => {
      if (r.path === "") return { ...r, body: "", rawBody: null };
      let body = "";
      let rawBody: string | null = null;
      try {
        body = (await readPost(date, r.platform)).body.trim();
      } catch {
        body = "";
      }
      if (r.humanised) {
        try {
          rawBody = (await readMarkdown(rawPath(date, r.platform))).body.trim();
        } catch {
          rawBody = null;
        }
      }
      return { ...r, body, rawBody };
    }),
  );

  return { ok: true, path: relIdea, picked: angleTitle, format: angleFormat, draftResults };
}

export type PersistedVariant = {
  path: string;
  variant_index: number;
  selected: boolean;
  data: Record<string, unknown>;
  body: string;
};

async function listPostVariants(date: string, platform: Platform): Promise<PersistedVariant[]> {
  const variantsDir = `${dailyDir(date)}/variants`;
  let names: string[];
  try {
    names = await fs.readdir(resolveContentPath(variantsDir));
  } catch (err) {
    if (isEnoent(err)) return [];
    throw err;
  }
  const re = new RegExp(`^${platform}-v([1-9])\\.md$`);
  const indices: number[] = [];
  for (const name of names) {
    const m = re.exec(name);
    if (m) indices.push(Number(m[1]));
  }
  indices.sort((a, b) => a - b);

  const items: PersistedVariant[] = [];
  for (const idx of indices) {
    const vDoc = await readPost(date, platform, idx);
    items.push({
      path: vDoc.path,
      variant_index: idx,
      selected: Boolean(vDoc.data.selected),
      data: vDoc.data,
      body: vDoc.body.trim(),
    });
  }
  return items;
}

export async function getDailyPostState(input: { date: unknown; platform: unknown }) {
  let date: string;
  let platform: Platform;
  try {
    date = assertDate(input.date);
    platform = assertPlatform(input.platform);
  } catch (err) {
    throw new ValidationError(err instanceof Error ? err.message : "Invalid date or platform.");
  }

  let post: { path: string } & MarkdownDoc;
  try {
    post = await readPost(date, platform);
  } catch (err) {
    if (isEnoent(err)) throw new NotFoundError("Post not found.");
    throw err;
  }

  let rawBody: string | null = null;
  try {
    rawBody = (await readMarkdown(rawPath(date, platform))).body.trim();
  } catch (err) {
    if (!isEnoent(err)) throw err;
  }

  const variants = await listPostVariants(date, platform);
  return {
    ok: true as const,
    path: post.path,
    data: post.data,
    body: post.body.trim(),
    rawBody,
    variants,
  };
}

export async function updateDailyPostMeta(input: {
  date: unknown;
  platform: unknown;
  review_required?: unknown;
  status?: unknown;
  edit_rating?: unknown;
  selected_variant_index?: unknown;
}) {
  let date: string;
  let platform: Platform;
  try {
    date = assertDate(input.date);
    platform = assertPlatform(input.platform);
  } catch (err) {
    throw new ValidationError(err instanceof Error ? err.message : "Invalid date or platform.");
  }

  if (input.review_required !== undefined && typeof input.review_required !== "boolean") {
    throw new ValidationError("review_required must be a boolean.");
  }
  if (input.status !== undefined && input.status !== "draft" && input.status !== "reviewed") {
    throw new ValidationError('status must be "draft" or "reviewed".');
  }
  if (
    input.edit_rating !== undefined &&
    input.edit_rating !== null &&
    (typeof input.edit_rating !== "number" ||
      !Number.isInteger(input.edit_rating) ||
      input.edit_rating < 1 ||
      input.edit_rating > 5)
  ) {
    throw new ValidationError("edit_rating must be null or an integer from 1 to 5.");
  }

  let selectedVariantIdx: number | undefined;
  if (input.selected_variant_index !== undefined) {
    try {
      selectedVariantIdx = assertVariantIndex(input.selected_variant_index);
    } catch (err) {
      throw new ValidationError(err instanceof Error ? err.message : "Invalid selected_variant_index.");
    }
  }

  if (
    input.review_required === undefined &&
    input.status === undefined &&
    input.edit_rating === undefined &&
    selectedVariantIdx === undefined
  ) {
    throw new ValidationError("Provide at least one field to update.");
  }

  let post: { path: string } & MarkdownDoc;
  try {
    post = await readPost(date, platform);
  } catch (err) {
    if (isEnoent(err)) throw new NotFoundError("Post not found.");
    throw err;
  }

  if (selectedVariantIdx !== undefined) {
    let chosen: { path: string } & MarkdownDoc;
    try {
      chosen = await readPost(date, platform, selectedVariantIdx);
    } catch (err) {
      if (isEnoent(err)) throw new NotFoundError("Variant not found.");
      throw err;
    }

    post.body = `\n${chosen.body.trim()}\n`;
    if (chosen.data.lint !== undefined) {
      post.data.lint = chosen.data.lint;
    }
    post.data.variant_index = selectedVariantIdx;

    const allVariants = await listPostVariants(date, platform);
    for (const v of allVariants) {
      const vDoc = await readPost(date, platform, v.variant_index);
      vDoc.data.selected = v.variant_index === selectedVariantIdx;
      await writeMarkdown(variantPath(date, platform, v.variant_index), vDoc);
    }
  }

  if (input.review_required !== undefined) {
    post.data.review_required = input.review_required;
    const bodyText = post.body.trim();
    const lint = lintPost({
      platform,
      body: bodyText,
      length: validLengthOrUndefined(post.data.length),
      reviewRequired: input.review_required,
      softWarnings: linterSoftWarnings(),
    });
    post.data.lint = {
      hard: lint.hard.map(issueText),
      soft: lint.soft.map(issueText),
    };
  }

  if (input.status !== undefined) {
    post.data.status = input.status;
  }

  if (input.edit_rating !== undefined) {
    post.data.edit_rating = input.edit_rating;
  }

  await writeMarkdown(postPath(date, platform), post);
  return {
    ok: true as const,
    path: post.path,
    data: post.data,
    body: post.body.trim(),
  };
}

export async function humaniseText(input: {
  text: unknown;
  date?: unknown;
  platform?: unknown;
  scope?: unknown;
  week?: unknown;
}): Promise<
  | { skipped: true; reason: string }
  | {
      skipped: false;
      keptNumbers: boolean;
      before: string;
      rewrite: string;
      changes: string[];
      lint?: LintResult;
    }
> {
  if (typeof input.text !== "string" || input.text.trim() === "") {
    throw new ValidationError("text is required and must be non-empty.");
  }
  const text = input.text;

  if (input.scope !== undefined && input.scope !== "daily" && input.scope !== "week") {
    throw new ValidationError('scope must be "daily" or "week".');
  }
  if (input.week !== undefined && typeof input.week !== "string") {
    throw new ValidationError("week must be a string.");
  }

  let date: string | undefined;
  if (input.date !== undefined) {
    try {
      date = assertDate(input.date);
    } catch (err) {
      throw new ValidationError(err instanceof Error ? err.message : "Invalid date.");
    }
  }

  let platform: Platform | undefined;
  if (input.platform !== undefined) {
    try {
      platform = assertPlatform(input.platform);
    } catch (err) {
      throw new ValidationError(err instanceof Error ? err.message : "Invalid platform.");
    }
  }

  if (date !== undefined && platform === undefined && input.scope !== "week") {
    throw new ValidationError("platform is required when date is provided.");
  }

  if (!humanise()) {
    return { skipped: true, reason: "Humanise is off." };
  }

  let postDoc: ({ path: string } & MarkdownDoc) | null = null;
  if (date && platform && input.scope !== "week") {
    try {
      postDoc = await readPost(date, platform);
    } catch (err) {
      if (isEnoent(err)) throw new NotFoundError("Post not found.");
      throw err;
    }
  }

  const res = await callJson("humanise", { user: humaniseUser(text) }, HumaniseSchema);
  const rewrite = stripFences(res.rewrite);

  if (!keepsNumbers(text, rewrite)) {
    return {
      skipped: false,
      keptNumbers: false,
      before: text,
      rewrite: text,
      changes: [],
    };
  }

  if (date && platform && postDoc && input.scope !== "week") {
    const rPath = rawPath(date, platform);
    if (!(await fileExists(rPath))) {
      await writeMarkdown(rPath, {
        data: { id: `${date}-${platform}-raw`, platform, humanised: false },
        body: `\n${text}\n`,
      });
    }

    const lint = lintPost({
      platform,
      body: rewrite,
      length: validLengthOrUndefined(postDoc.data.length),
      reviewRequired: Boolean(postDoc.data.review_required),
      softWarnings: linterSoftWarnings(),
    });

    postDoc.body = `\n${rewrite}\n`;
    postDoc.data.humanised = true;
    postDoc.data.lint = {
      hard: lint.hard.map(issueText),
      soft: lint.soft.map(issueText),
    };
    await writeMarkdown(postPath(date, platform), postDoc);

    return {
      skipped: false,
      keptNumbers: true,
      before: text,
      rewrite,
      changes: res.changes,
      lint,
    };
  }

  const lint = platform
    ? lintPost({
        platform,
        body: rewrite,
        softWarnings: linterSoftWarnings(),
      })
    : undefined;

  return {
    skipped: false,
    keptNumbers: true,
    before: text,
    rewrite,
    changes: res.changes,
    ...(lint ? { lint } : {}),
  };
}

export function lintPostAction(input: {
  platform: unknown;
  body: unknown;
  hook?: unknown;
  hashtags?: unknown;
  questionCount?: unknown;
  length?: unknown;
  reviewRequired?: unknown;
}): LintResult {
  let platform: Platform;
  try {
    platform = assertPlatform(input.platform);
  } catch (err) {
    throw new ValidationError(err instanceof Error ? err.message : "Invalid platform.");
  }

  if (typeof input.body !== "string") {
    throw new ValidationError("body must be a string.");
  }
  if (input.hook !== undefined && typeof input.hook !== "string") {
    throw new ValidationError("hook must be a string.");
  }
  if (
    input.hashtags !== undefined &&
    (!Array.isArray(input.hashtags) || input.hashtags.some((h) => typeof h !== "string"))
  ) {
    throw new ValidationError("hashtags must be an array of strings.");
  }
  if (
    input.questionCount !== undefined &&
    (typeof input.questionCount !== "number" || !Number.isFinite(input.questionCount) || input.questionCount < 0)
  ) {
    throw new ValidationError("questionCount must be a non-negative number.");
  }
  if (input.reviewRequired !== undefined && typeof input.reviewRequired !== "boolean") {
    throw new ValidationError("reviewRequired must be a boolean.");
  }

  const normLength = input.length !== undefined ? normalizeLength(input.length) : undefined;

  return lintPost({
    platform,
    body: input.body,
    ...(input.hook !== undefined ? { hook: input.hook } : {}),
    ...(input.hashtags !== undefined ? { hashtags: input.hashtags } : {}),
    ...(input.questionCount !== undefined ? { questionCount: input.questionCount } : {}),
    ...(normLength !== undefined ? { length: normLength } : {}),
    ...(input.reviewRequired !== undefined ? { reviewRequired: input.reviewRequired } : {}),
    softWarnings: linterSoftWarnings(),
  });
}

export type VariantItem = {
  variant_index: number;
  hook: string;
  body: string;
  lint: LintResult;
};

export async function generateVariants(input: {
  body: unknown;
  date?: unknown;
  platform?: unknown;
  topic?: unknown;
  angle?: unknown;
  length?: unknown;
  count?: unknown;
}): Promise<{ skipped: true; reason: string; variants: VariantItem[] } | { skipped: false; variants: VariantItem[] }> {
  if (typeof input.body !== "string" || input.body.trim() === "") {
    throw new ValidationError("body is required and must be non-empty.");
  }
  const body = input.body;

  let date: string | undefined;
  if (input.date !== undefined) {
    try {
      date = assertDate(input.date);
    } catch (err) {
      throw new ValidationError(err instanceof Error ? err.message : "Invalid date.");
    }
  }

  let platform: Platform | undefined;
  if (input.platform !== undefined) {
    try {
      platform = assertPlatform(input.platform);
    } catch (err) {
      throw new ValidationError(err instanceof Error ? err.message : "Invalid platform.");
    }
  }

  if (date !== undefined && platform === undefined) {
    throw new ValidationError("platform is required when date is provided.");
  }

  const normLength = input.length !== undefined ? normalizeLength(input.length) : undefined;

  if (input.topic !== undefined && typeof input.topic !== "string") {
    throw new ValidationError("topic must be a string.");
  }
  if (input.angle !== undefined && typeof input.angle !== "string") {
    throw new ValidationError("angle must be a string.");
  }

  const flagN = variantsFlag();
  if (flagN === 1) {
    return { skipped: true, reason: "Variants are off.", variants: [] };
  }

  const n = input.count ?? flagN;
  if (n !== 2 && n !== 3) {
    throw new ValidationError("count must be 2 or 3.");
  }

  let existing: ({ path: string } & MarkdownDoc) | null = null;
  if (date && platform) {
    try {
      existing = await readPost(date, platform);
    } catch (err) {
      if (!isEnoent(err)) throw err;
    }
  }

  const resolvedLength = normLength ?? validLengthOrUndefined(existing?.data.length);
  const resolvedReviewRequired = Boolean(existing?.data.review_required ?? false);
  const resolvedTopic = input.topic ?? (typeof existing?.data.topic === "string" ? existing.data.topic : "");
  const resolvedAngle = input.angle ?? (typeof existing?.data.angle === "string" ? existing.data.angle : "");
  const resolvedModel = typeof existing?.data.model === "string" ? existing.data.model : "variants";
  const resolvedHumanised = Boolean(existing?.data.humanised ?? false);

  const rawList = await callJson("variants", { user: variantsUser(body, n) }, VariantsSchema);
  const sorted = [...rawList].sort((a, b) => a.variant_index - b.variant_index).slice(0, n);

  const lintPlatform: Platform = platform ?? "linkedin";
  const variants: VariantItem[] = [];

  for (const item of sorted) {
    const vb = stripFences(item.body);
    if (!keepsNumbers(body, vb)) continue;
    const idx = variants.length + 1;
    const lint = lintPost({
      platform: lintPlatform,
      body: vb,
      hook: item.hook,
      ...(resolvedLength ? { length: resolvedLength } : {}),
      reviewRequired: resolvedReviewRequired,
      softWarnings: linterSoftWarnings(),
    });
    variants.push({ variant_index: idx, hook: item.hook, body: vb, lint });
  }

  if (date && platform) {
    for (const v of variants) {
      const rel = await saveVariant({
        date,
        platform,
        topic: resolvedTopic,
        angle: resolvedAngle,
        model: resolvedModel,
        body: v.body,
        length: resolvedLength ?? "medium",
        humanised: resolvedHumanised,
        reviewRequired: resolvedReviewRequired,
        variantIndex: v.variant_index,
        selected: false,
      });
      const vDoc = await readMarkdown(rel);
      vDoc.data.lint = {
        hard: v.lint.hard.map(issueText),
        soft: v.lint.soft.map(issueText),
      };
      await writeMarkdown(rel, vDoc);
    }
  }

  return { skipped: false, variants };
}

export async function regenerateLength(input: {
  date: unknown;
  platform: unknown;
  length: unknown;
  pillar?: unknown;
  topic?: unknown;
  angle?: unknown;
  scope?: unknown;
  week?: unknown;
  day?: unknown;
}): Promise<{
  ok: true;
  length: PostLength;
  body: string;
  previousPath: string | null;
  lint: LintResult;
}> {
  let date: string;
  let platform: Platform;
  try {
    date = assertDate(input.date);
    platform = assertPlatform(input.platform);
  } catch (err) {
    throw new ValidationError(err instanceof Error ? err.message : "Invalid date or platform.");
  }

  const normLength = normalizeLength(input.length);

  if (input.topic !== undefined && typeof input.topic !== "string") {
    throw new ValidationError("topic must be a string.");
  }
  if (input.angle !== undefined && typeof input.angle !== "string") {
    throw new ValidationError("angle must be a string.");
  }
  if (input.pillar !== undefined && typeof input.pillar !== "string") {
    throw new ValidationError("pillar must be a string.");
  }

  let existing: ({ path: string } & MarkdownDoc) | null = null;
  try {
    existing = await readPost(date, platform);
  } catch (err) {
    if (!isEnoent(err)) throw err;
  }

  const topic = (input.topic?.trim() || (typeof existing?.data.topic === "string" ? existing.data.topic.trim() : "")) ?? "";
  const angle = (input.angle?.trim() || (typeof existing?.data.angle === "string" ? existing.data.angle.trim() : "")) ?? "";

  if (!existing && (!topic || !angle)) {
    throw new NotFoundError("Post not found.");
  }
  if (!topic || !angle) {
    throw new ValidationError("topic and angle are required when post metadata is incomplete.");
  }

  let previousPath: string | null = null;
  if (existing) {
    const prevBody = existing.body.trim();
    previousPath = `${dailyDir(date)}/raw/${platform}-prev-${normLength}.md`;
    await writeMarkdown(previousPath, {
      data: {
        id: `${date}-${platform}-prev-${normLength}`,
        platform,
        length: validLengthOrUndefined(existing.data.length) ?? "medium",
        saved_at: new Date().toISOString(),
      },
      body: `\n${prevBody}\n`,
    });
  }

  const voice = await readVoiceOrFallback("voice.md");
  const system = adaptSystem(platform, normLength, voice);

  let gen = await callModel("adapt", { system, user: adaptUser(platform, normLength, topic, angle) });
  let text = stripFences(gen.text);

  if (!inRange(platform, normLength, text)) {
    const [min, max] = BODY_RANGES[platform][normLength];
    const retryNote = `Your previous attempt was ${measure(platform, text)} ${UNIT[platform]}. It must be ${min} to ${max} ${UNIT[platform]}.`;
    gen = await callModel("adapt", {
      system,
      user: adaptUser(platform, normLength, topic, angle, retryNote),
    });
    text = stripFences(gen.text);
  }

  const rawGenerated = text;
  let didHumanise = false;
  if (humanise()) {
    try {
      const h = await callJson("humanise", { user: humaniseUser(rawGenerated) }, HumaniseSchema);
      const rewrite = stripFences(h.rewrite);
      if (keepsNumbers(rawGenerated, rewrite)) {
        text = rewrite;
        didHumanise = true;
      }
    } catch {
      // Keep non-humanised text on failure.
    }
  }

  const reviewRequired = Boolean(existing?.data.review_required ?? false);
  const lint = lintPost({
    platform,
    body: text,
    length: normLength,
    reviewRequired,
    softWarnings: linterSoftWarnings(),
  });

  if (didHumanise) {
    await writeMarkdown(rawPath(date, platform), {
      data: { id: `${date}-${platform}-raw`, platform, humanised: false },
      body: `\n${rawGenerated}\n`,
    });
  }

  if (existing) {
    existing.data.length = normLength;
    existing.data.model = gen.model;
    existing.data.humanised = didHumanise;
    existing.data.lint = {
      hard: lint.hard.map(issueText),
      soft: lint.soft.map(issueText),
    };
    existing.body = `\n${text}\n`;
    await writeMarkdown(postPath(date, platform), existing);
  } else {
    const rel = await savePost({
      date,
      platform,
      topic,
      angle,
      model: gen.model,
      body: text,
      length: normLength,
      humanised: didHumanise,
      ...(didHumanise ? { rawBody: rawGenerated } : {}),
    });
    const saved = await readMarkdown(rel);
    saved.data.lint = {
      hard: lint.hard.map(issueText),
      soft: lint.soft.map(issueText),
    };
    await writeMarkdown(rel, saved);
  }

  return {
    ok: true,
    length: normLength,
    body: text,
    previousPath,
    lint,
  };
}

export { PLATFORMS };
