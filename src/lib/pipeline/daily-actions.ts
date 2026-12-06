import { promises as fs } from "node:fs";
import { humanise, linterSoftWarnings, variants as variantsFlag } from "../features/flags";
import { callJson, callModel } from "../gateway";
import { lintPost, type LintResult } from "../linter";
import { PLATFORMS, dailyDir, ideaPath, postPath, rawPath, variantPath, type Platform } from "../store/daily";
import { readIdeas } from "../store/ideas";
import { readMarkdown, writeMarkdown, type MarkdownDoc } from "../store/markdown";
import { resolveContentPath } from "../store/paths";
import { isEnoent } from "../store/fs-utils";
import { readPost, savePost, saveVariant, type PostDoc, type PostLength } from "../store/posts";
import { readVoice } from "../store/voice";
import {
  angleFormat,
  applyBodyEdit,
  applyHumanised,
  applyRegenerated,
  applyVariantChoice,
  lintPayload,
  pickTopic,
  postLintInput,
  previousDoc,
  previousPath as prevPath,
  rawDoc,
  regenerateTopicAngle,
  selectVariants,
  updateYourPickSection,
  variantContext,
  type VariantItem,
} from "./daily-doc";
import {
  parseDatePlatform,
  parseHumaniseInput,
  parseLintInput,
  parseMetaInput,
  parsePickInput,
  parseRegenerateInput,
  parseVariantsInput,
  variantCount,
} from "./daily-input";
import { draftPost } from "./draft";
import { draftDaily, type PlatformResult } from "./index";
import { NO_VOICE, adaptUser, humaniseUser, variantsUser } from "./prompts";
import { HumaniseSchema, VariantsSchema, keepsNumbers, stripFences } from "./shared";
import { ConflictError, NotFoundError, ValidationError } from "../http/errors";

export { HumaniseSchema, VariantsSchema, keepsNumbers, numbersIn, stripFences } from "./shared";
export { normalizeLength } from "./daily-input";
export type { VariantItem } from "./daily-doc";

export { ConflictError, NotFoundError, ValidationError };

async function fileExists(rel: string): Promise<boolean> {
  try {
    await fs.access(resolveContentPath(rel));
    return true;
  } catch {
    return false;
  }
}

async function readPostOr404(date: string, platform: Platform, message: string, index?: number): Promise<PostDoc> {
  try {
    return index === undefined ? await readPost(date, platform) : await readPost(date, platform, index);
  } catch (err) {
    if (isEnoent(err)) throw new NotFoundError(message);
    throw err;
  }
}

async function readPostOrNull(date: string, platform: Platform): Promise<PostDoc | null> {
  try {
    return await readPost(date, platform);
  } catch (err) {
    if (!isEnoent(err)) throw err;
    return null;
  }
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
}): Promise<{
  ok: true;
  path: string;
  picked: string;
  format: "text" | "carousel";
  draftResults?: HydratedDraftResult[];
}> {
  const { date, slug, angleTitle, draft, platforms } = parsePickInput(input);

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

  const format = angleFormat(doc.body, angleTitle);

  if (!draft) {
    return { ok: true, path: relIdea, picked: angleTitle, format };
  }

  if (format === "carousel") {
    return { ok: true, path: relIdea, picked: angleTitle, format: "carousel" };
  }

  const topic = pickTopic(doc, angleTitle);
  let draftOut;
  try {
    draftOut = await draftDaily({
      date,
      topic,
      angle: angleTitle,
      format: "text",
      ...(platforms ? { platforms } : {}),
    });
  } catch (err) {
    if (err instanceof ConflictError) {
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

  return { ok: true, path: relIdea, picked: angleTitle, format, draftResults };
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
  const { date, platform } = parseDatePlatform(input);

  const post = await readPostOr404(date, platform, "Post not found.");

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
  body?: unknown;
}) {
  const meta = parseMetaInput(input);
  const { date, platform } = meta;

  const post = await readPostOr404(date, platform, "Post not found.");

  if (meta.selectedVariantIdx !== undefined) {
    const chosen = await readPostOr404(date, platform, "Variant not found.", meta.selectedVariantIdx);
    applyVariantChoice(post, chosen, meta.selectedVariantIdx);

    const allVariants = await listPostVariants(date, platform);
    for (const v of allVariants) {
      const vDoc = await readPost(date, platform, v.variant_index);
      vDoc.data.selected = v.variant_index === meta.selectedVariantIdx;
      await writeMarkdown(variantPath(date, platform, v.variant_index), vDoc);
    }
  }

  if (meta.body !== undefined) {
    applyBodyEdit(post, meta.body);
  }

  if (meta.reviewRequired !== undefined || meta.body !== undefined) {
    if (meta.reviewRequired !== undefined) post.data.review_required = meta.reviewRequired;
    const lint = lintPost(postLintInput(platform, post.body.trim(), post, linterSoftWarnings()));
    post.data.lint = lintPayload(lint);
  }

  if (meta.status !== undefined) {
    post.data.status = meta.status;
  }

  if (meta.editRating !== undefined) {
    post.data.edit_rating = meta.editRating;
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
  const { text, scope, date, platform } = parseHumaniseInput(input);

  if (!humanise()) {
    return { skipped: true, reason: "Humanise is off." };
  }

  let postDoc: PostDoc | null = null;
  if (date && platform && scope !== "week") {
    postDoc = await readPostOr404(date, platform, "Post not found.");
  }

  const { data: res } = await callJson("humanise", { user: humaniseUser(text) }, HumaniseSchema);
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

  if (date && platform && postDoc && scope !== "week") {
    const rPath = rawPath(date, platform);
    if (!(await fileExists(rPath))) {
      await writeMarkdown(rPath, rawDoc(date, platform, text));
    }

    const lint = lintPost(postLintInput(platform, rewrite, postDoc, linterSoftWarnings()));
    applyHumanised(postDoc, rewrite, lint);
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
  return lintPost({ ...parseLintInput(input), softWarnings: linterSoftWarnings() });
}

export async function generateVariants(input: {
  body: unknown;
  date?: unknown;
  platform?: unknown;
  topic?: unknown;
  angle?: unknown;
  length?: unknown;
  count?: unknown;
}): Promise<{ skipped: true; reason: string; variants: VariantItem[] } | { skipped: false; variants: VariantItem[] }> {
  const parsed = parseVariantsInput(input);
  const { body, date, platform } = parsed;

  const flagN = variantsFlag();
  if (flagN === 1) {
    return { skipped: true, reason: "Variants are off.", variants: [] };
  }

  const n = variantCount(input.count, flagN);

  if (date && platform) {
    for (let i = 1; i <= 3; i++) {
      const rel = variantPath(date, platform, i);
      if (await fileExists(rel)) {
        throw new ConflictError("Variants for this post already exist, so nothing was overwritten. They are listed under the post.");
      }
    }
  }

  const existing = date && platform ? await readPostOrNull(date, platform) : null;
  const ctx = variantContext(parsed, existing);

  const { data: rawList } = await callJson("variants", { user: variantsUser(body, n) }, VariantsSchema);
  const variants = selectVariants(
    body,
    rawList.map((item) => ({ ...item, body: stripFences(item.body) })),
    n,
    {
      platform: platform ?? "linkedin",
      ...(ctx.length ? { length: ctx.length } : {}),
      reviewRequired: ctx.reviewRequired,
      softWarnings: linterSoftWarnings(),
    },
  );

  if (date && platform) {
    for (const v of variants) {
      const rel = await saveVariant({
        date,
        platform,
        topic: ctx.topic,
        angle: ctx.angle,
        model: ctx.model,
        body: v.body,
        length: ctx.length ?? "medium",
        humanised: ctx.humanised,
        reviewRequired: ctx.reviewRequired,
        variantIndex: v.variant_index,
        selected: false,
      });
      const vDoc = await readMarkdown(rel);
      vDoc.data.lint = lintPayload(v.lint);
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
  const parsed = parseRegenerateInput(input);
  const { date, platform, length: normLength } = parsed;

  const existing = await readPostOrNull(date, platform);
  const { topic, angle } = regenerateTopicAngle(parsed, existing);

  if (!existing && (!topic || !angle)) {
    throw new NotFoundError("Post not found.");
  }
  if (!topic || !angle) {
    throw new ValidationError("topic and angle are required when post metadata is incomplete.");
  }

  let previousPath: string | null = null;
  if (existing) {
    previousPath = prevPath(dailyDir(date), platform, normLength);
    await writeMarkdown(previousPath, previousDoc(date, platform, normLength, existing, new Date().toISOString()));
  }

  const voice = (await readVoice("voice.md")) ?? NO_VOICE;
  const draft = await draftPost(
    {
      platform,
      length: normLength,
      voice,
      user: (retryNote) => adaptUser(platform, normLength, topic, angle, retryNote),
      humanise: humanise(),
      reviewRequired: Boolean(existing?.data.review_required ?? false),
      softWarnings: linterSoftWarnings(),
    },
    { callModel, callJson },
  );
  const { raw: rawGenerated, body: text, humanised: didHumanise, model, lint } = draft;

  if (didHumanise) {
    await writeMarkdown(rawPath(date, platform), rawDoc(date, platform, rawGenerated));
  } else {
    await fs.rm(resolveContentPath(rawPath(date, platform)), { force: true });
  }

  if (existing) {
    applyRegenerated(existing, { length: normLength, model, humanised: didHumanise, lint, body: text });
    await writeMarkdown(postPath(date, platform), existing);
  } else {
    const rel = await savePost({
      date,
      platform,
      topic,
      angle,
      model,
      body: text,
      length: normLength,
      humanised: didHumanise,
      ...(didHumanise ? { rawBody: rawGenerated } : {}),
    });
    const saved = await readMarkdown(rel);
    saved.data.lint = lintPayload(lint);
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
