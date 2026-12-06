import { z } from "zod";
import { EDIT_RATINGS, PLATFORMS, POST_FORMATS, POST_LENGTHS, POST_STATUSES } from "./enums";

export const PostStatusSchema = z.enum(POST_STATUSES);
export const PlatformSchema = z.enum(PLATFORMS);
export const PostLengthSchema = z.enum(POST_LENGTHS);
export const PostFormatSchema = z.enum(POST_FORMATS);
export const StoredLengthSchema = z.union([PostLengthSchema, z.literal("standard")]);
export const EditRatingSchema = z.union([z.enum(EDIT_RATINGS), z.number().int().min(1).max(5)]);
export const TimestampSchema = z.union([z.string(), z.date()]);
export const FreeTextSchema = z.preprocess(
  (v) => (v === null ? "" : typeof v === "number" ? String(v) : v),
  z.string(),
);

const IssueList = z.array(z.unknown());

export const StoredLintSchema = z
  .object({ hard: IssueList.optional(), soft: IssueList.optional(), hardFails: IssueList.optional() })
  .passthrough();

export const PostFrontmatterSchema = z
  .object({
    id: z.string().optional(),
    week: z.string().optional(),
    platform: PlatformSchema.optional(),
    status: PostStatusSchema.optional(),
    topic: FreeTextSchema.optional(),
    angle: FreeTextSchema.optional(),
    format: PostFormatSchema.optional(),
    model: z.string().optional(),
    created: TimestampSchema.optional(),
    edit_rating: EditRatingSchema.nullable().optional(),
    review_required: z.boolean().optional(),
    reviewed: z.boolean().optional(),
    lint: StoredLintSchema.optional(),
    variant_index: z.number().int().optional(),
    selected: z.boolean().optional(),
    length: StoredLengthSchema.optional(),
    humanised: z.boolean().optional(),
    rendered: z.boolean().optional(),
    model_attempts: z.array(z.string()).optional(),
    notes: z.array(z.string()).optional(),
  })
  .passthrough();

export type PostFrontmatter = z.infer<typeof PostFrontmatterSchema>;
export type StoredLint = z.infer<typeof StoredLintSchema>;

export function parseFrontmatter<T extends z.ZodTypeAny>(schema: T, data: unknown, source: string): z.infer<T> {
  const res = schema.safeParse(data ?? {});
  if (!res.success) {
    const detail = res.error.issues
      .map((i) => `${i.path.join(".") || "frontmatter"}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid frontmatter in content/${source}: ${detail}`);
  }
  return res.data;
}

export function parsePostFrontmatter(data: unknown, source = "post"): PostFrontmatter {
  return parseFrontmatter(PostFrontmatterSchema, data, source);
}
