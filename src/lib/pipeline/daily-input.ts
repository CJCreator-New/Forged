import type { LintInput } from "../linter";
import { assertDate, assertPlatform, assertSlug, assertVariantIndex, type Platform } from "../store/daily";
import type { PostLength } from "../store/posts";
import { ValidationError } from "../http/errors";

function checked<T>(fn: () => T, fallback: string): T {
  try {
    return fn();
  } catch (err) {
    throw new ValidationError(err instanceof Error ? err.message : fallback);
  }
}

function optionalDate(value: unknown): string | undefined {
  return value === undefined ? undefined : checked(() => assertDate(value), "Invalid date.");
}

function optionalPlatform(value: unknown): Platform | undefined {
  return value === undefined ? undefined : checked(() => assertPlatform(value), "Invalid platform.");
}

function optionalString(value: unknown, name: string): string | undefined {
  if (value !== undefined && typeof value !== "string") {
    throw new ValidationError(`${name} must be a string.`);
  }
  return value;
}

export function normalizeLength(val: unknown): PostLength {
  if (val === "standard" || val === "medium") return "medium";
  if (val === "short" || val === "long") return val;
  throw new ValidationError("Length must be short, medium, standard, or long.");
}

export function parseDatePlatform(input: { date: unknown; platform: unknown }): { date: string; platform: Platform } {
  return checked(
    () => ({ date: assertDate(input.date), platform: assertPlatform(input.platform) }),
    "Invalid date or platform.",
  );
}

export type PickInput = {
  date: string;
  slug: string;
  angleTitle: string;
  draft: boolean;
  platforms?: Platform[];
};

export function parsePickInput(input: {
  date: unknown;
  slug: unknown;
  angleTitle: unknown;
  draft?: unknown;
  platforms?: unknown;
}): PickInput {
  const { date, slug } = checked(
    () => ({ date: assertDate(input.date), slug: assertSlug(input.slug) }),
    "Invalid date or slug.",
  );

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
    const list: unknown[] = input.platforms;
    platforms = checked(() => list.map((p) => assertPlatform(p)), "Invalid platform.");
  }

  return { date, slug, angleTitle, draft: input.draft === true, ...(platforms ? { platforms } : {}) };
}

export type MetaInput = {
  date: string;
  platform: Platform;
  reviewRequired?: boolean;
  status?: "draft" | "reviewed";
  editRating?: number | null;
  selectedVariantIdx?: number;
  body?: string;
};

export function parseMetaInput(input: {
  date: unknown;
  platform: unknown;
  review_required?: unknown;
  status?: unknown;
  edit_rating?: unknown;
  selected_variant_index?: unknown;
  body?: unknown;
}): MetaInput {
  const { date, platform } = parseDatePlatform(input);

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

  if (input.body !== undefined && (typeof input.body !== "string" || input.body.trim() === "")) {
    throw new ValidationError("body must be non-empty text.");
  }
  if (input.body !== undefined && input.selected_variant_index !== undefined) {
    throw new ValidationError("Send either body or selected_variant_index, not both.");
  }

  const index = input.selected_variant_index;
  const selectedVariantIdx =
    index === undefined ? undefined : checked(() => assertVariantIndex(index), "Invalid selected_variant_index.");

  if (
    input.review_required === undefined &&
    input.status === undefined &&
    input.edit_rating === undefined &&
    selectedVariantIdx === undefined &&
    input.body === undefined
  ) {
    throw new ValidationError("Provide at least one field to update.");
  }

  return {
    date,
    platform,
    ...(input.review_required !== undefined ? { reviewRequired: input.review_required } : {}),
    ...(input.status !== undefined ? { status: input.status } : {}),
    ...(input.edit_rating !== undefined ? { editRating: input.edit_rating } : {}),
    ...(selectedVariantIdx !== undefined ? { selectedVariantIdx } : {}),
    ...(input.body !== undefined ? { body: input.body } : {}),
  };
}

export type HumaniseInput = {
  text: string;
  scope?: "daily" | "week";
  date?: string;
  platform?: Platform;
};

export function parseHumaniseInput(input: {
  text: unknown;
  date?: unknown;
  platform?: unknown;
  scope?: unknown;
  week?: unknown;
}): HumaniseInput {
  if (typeof input.text !== "string" || input.text.trim() === "") {
    throw new ValidationError("text is required and must be non-empty.");
  }
  const text = input.text;

  if (input.scope !== undefined && input.scope !== "daily" && input.scope !== "week") {
    throw new ValidationError('scope must be "daily" or "week".');
  }
  const scope = input.scope;
  optionalString(input.week, "week");

  const date = optionalDate(input.date);
  const platform = optionalPlatform(input.platform);

  if (date !== undefined && platform === undefined && scope !== "week") {
    throw new ValidationError("platform is required when date is provided.");
  }

  return { text, ...(scope ? { scope } : {}), ...(date ? { date } : {}), ...(platform ? { platform } : {}) };
}

export function parseLintInput(input: {
  platform: unknown;
  body: unknown;
  hook?: unknown;
  hashtags?: unknown;
  questionCount?: unknown;
  length?: unknown;
  reviewRequired?: unknown;
}): Omit<LintInput, "softWarnings"> {
  const platform = checked(() => assertPlatform(input.platform), "Invalid platform.");

  if (typeof input.body !== "string") {
    throw new ValidationError("body must be a string.");
  }
  const hook = optionalString(input.hook, "hook");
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

  return {
    platform,
    body: input.body,
    ...(hook !== undefined ? { hook } : {}),
    ...(input.hashtags !== undefined ? { hashtags: input.hashtags as string[] } : {}),
    ...(input.questionCount !== undefined ? { questionCount: input.questionCount } : {}),
    ...(normLength !== undefined ? { length: normLength } : {}),
    ...(input.reviewRequired !== undefined ? { reviewRequired: input.reviewRequired } : {}),
  };
}

export type VariantsInput = {
  body: string;
  date?: string;
  platform?: Platform;
  length?: PostLength;
  topic?: string;
  angle?: string;
};

export function parseVariantsInput(input: {
  body: unknown;
  date?: unknown;
  platform?: unknown;
  topic?: unknown;
  angle?: unknown;
  length?: unknown;
}): VariantsInput {
  if (typeof input.body !== "string" || input.body.trim() === "") {
    throw new ValidationError("body is required and must be non-empty.");
  }
  const body = input.body;

  const date = optionalDate(input.date);
  const platform = optionalPlatform(input.platform);

  if (date !== undefined && platform === undefined) {
    throw new ValidationError("platform is required when date is provided.");
  }

  const length = input.length !== undefined ? normalizeLength(input.length) : undefined;
  const topic = optionalString(input.topic, "topic");
  const angle = optionalString(input.angle, "angle");

  return {
    body,
    ...(date ? { date } : {}),
    ...(platform ? { platform } : {}),
    ...(length ? { length } : {}),
    ...(topic !== undefined ? { topic } : {}),
    ...(angle !== undefined ? { angle } : {}),
  };
}

export function variantCount(count: unknown, flagN: number): 2 | 3 {
  const n = count ?? flagN;
  if (n !== 2 && n !== 3) {
    throw new ValidationError("count must be 2 or 3.");
  }
  return n;
}

export type RegenerateInput = {
  date: string;
  platform: Platform;
  length: PostLength;
  topic?: string;
  angle?: string;
};

export function parseRegenerateInput(input: {
  date: unknown;
  platform: unknown;
  length: unknown;
  pillar?: unknown;
  topic?: unknown;
  angle?: unknown;
}): RegenerateInput {
  const { date, platform } = parseDatePlatform(input);
  const length = normalizeLength(input.length);
  const topic = optionalString(input.topic, "topic");
  const angle = optionalString(input.angle, "angle");
  optionalString(input.pillar, "pillar");
  return {
    date,
    platform,
    length,
    ...(topic !== undefined ? { topic } : {}),
    ...(angle !== undefined ? { angle } : {}),
  };
}
