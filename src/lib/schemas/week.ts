import { z } from "zod";
import { FreeTextSchema, PlatformSchema, PostFormatSchema, PostFrontmatterSchema, TimestampSchema } from "./post";

export const BriefFrontmatterSchema = z
  .object({
    week: z.string().optional(),
    goal: FreeTextSchema.optional(),
    audience: z.union([z.null(), FreeTextSchema]).optional(),
    key_points: z.union([z.array(z.string()), z.string()]).optional(),
    cta: z.union([z.null(), FreeTextSchema]).optional(),
    link: z.string().nullable().optional(),
    topic: FreeTextSchema.optional(),
    angle: FreeTextSchema.optional(),
    format: PostFormatSchema.optional(),
    review_required: z.boolean().optional(),
    updated: TimestampSchema.optional(),
  })
  .passthrough();

export const PillarFrontmatterSchema = z
  .object({
    week: z.string().optional(),
    topic: FreeTextSchema.optional(),
    angle: FreeTextSchema.optional(),
    model: z.string().optional(),
    created: TimestampSchema.optional(),
    updated: TimestampSchema.optional(),
  })
  .passthrough();

const docOf = <T extends z.ZodTypeAny>(data: T) => z.object({ path: z.string(), data, body: z.string() });

export const WeekBriefDocSchema = docOf(BriefFrontmatterSchema);
export const WeekPillarDocSchema = docOf(PillarFrontmatterSchema);

export const WeekDayPostEntrySchema = z.object({
  platform: PlatformSchema,
  path: z.string(),
  data: PostFrontmatterSchema,
  body: z.string(),
});

export const WeekDayDeckEntrySchema = z.object({
  channel: PlatformSchema,
  path: z.string(),
  deck: z.unknown(),
});

export const WeekDayStateSchema = z.object({
  date: z.string(),
  posts: z.array(WeekDayPostEntrySchema),
  decks: z.array(WeekDayDeckEntrySchema),
});

export const WeekStateSchema = z.object({
  week: z.string(),
  brief: WeekBriefDocSchema.nullable(),
  pillar: WeekPillarDocSchema.nullable(),
  days: z.array(WeekDayStateSchema),
});

export type BriefFrontmatter = z.infer<typeof BriefFrontmatterSchema>;
export type PillarFrontmatter = z.infer<typeof PillarFrontmatterSchema>;
export type WeekBriefDoc = z.infer<typeof WeekBriefDocSchema>;
export type WeekPillarDoc = z.infer<typeof WeekPillarDocSchema>;
export type WeekDayPostEntry = z.infer<typeof WeekDayPostEntrySchema>;
export type WeekDayDeckEntry = z.infer<typeof WeekDayDeckEntrySchema>;
export type WeekDayState = z.infer<typeof WeekDayStateSchema>;
export type WeekState = z.infer<typeof WeekStateSchema>;
