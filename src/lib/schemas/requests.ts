import { z } from "zod";
import { CHANNELS } from "../deck/schema";
import { CARDS, CORNERS, PADDINGS } from "../deck/styling";
import { HEX_RE, THEME_NAMES, type Colors } from "../deck/themes";
import type { WeekBriefInput, WeekPostPatch } from "../store/weeks";
import { assertDate, assertDateInWeek, assertWeek } from "./calendar";
import { convertLegacyEditRating, PLATFORMS, POST_STATUSES, assertPlatform, type EditRatingNumber } from "./enums";

const typed = (message: string) => ({ invalid_type_error: message, required_error: message });
const choice = (message: string) => ({ errorMap: () => ({ message }) });
const fail = (ctx: z.RefinementCtx, message: string) => {
  ctx.addIssue({ code: z.ZodIssueCode.custom, message });
  return z.NEVER;
};
const messageOf = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

function asserted<T>(check: (value: unknown) => T, fallback: string) {
  return z.unknown().transform((value, ctx) => {
    try {
      return check(value);
    } catch (err) {
      return fail(ctx, messageOf(err, fallback));
    }
  });
}

function text(max: number, message: string) {
  return z.string(typed(message)).trim().min(1, message).max(max, message);
}

const defined = <T extends object>(obj: T) =>
  Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as {
    [K in keyof T]?: Exclude<T[K], undefined>;
  };

export const JsonObject = z.record(z.string(), z.unknown(), typed("Send the request as a JSON object."));

export function fieldsFor<T extends object>() {
  return JsonObject as unknown as z.ZodType<T & Record<string, unknown>, z.ZodTypeDef, unknown>;
}

export const POST_TEXT_MAX = 10_000;
export const TOPIC_MAX = 300;
export const ANGLE_MAX = 1000;
export const PILLAR_MAX = 20_000;
const GOAL_MAX = 1000;
const SHORT_MAX = 300;
const LINK_MAX = 500;
const KEY_POINTS_MAX = 2000;

const tooLong = (field: string, max: number) =>
  `${field} is too long. Keep it under ${max.toLocaleString("en-US")} characters.`;

function checkCaps(obj: Record<string, unknown>, caps: Record<string, number>, ctx: z.RefinementCtx): void {
  for (const [key, max] of Object.entries(caps)) {
    const value = obj[key];
    if (typeof value === "string" && value.length > max) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: tooLong(key, max), path: [key] });
    }
  }
}

export function capped<T extends object>(caps: Partial<Record<keyof T & string, number>>) {
  return fieldsFor<T>().superRefine((obj, ctx) => checkCaps(obj, caps as Record<string, number>, ctx));
}

const DateField = asserted(assertDate, "The date is not valid.");
const PlatformField = asserted(assertPlatform, "The channel is not valid.");
const WeekField = asserted(assertWeek, "Invalid week.");
const FORMAT_MESSAGE = "format must be text or carousel.";
const Format = z.enum(["text", "carousel"], choice(FORMAT_MESSAGE));
const Length = z.enum(["short", "medium", "long"], choice("length must be short, medium, or long."));

export const IdeasBody = z.object(
  {
    topic: z
      .string(typed("Please type a topic."))
      .trim()
      .min(1, "Please type a topic.")
      .max(300, "The topic is too long. Keep it under 300 characters."),
  },
  typed("Send a topic as JSON."),
);

export const DraftBody = z.object(
  {
    date: DateField,
    topic: text(300, "Topic is missing or too long."),
    angle: text(ANGLE_MAX, "Angle is missing or too long."),
    platforms: z
      .array(z.enum(PLATFORMS, choice(`Platform must be one of: ${PLATFORMS.join(", ")}.`)), typed("Platforms must be a list of names."))
      .min(1, "Pick at least one platform.")
      .optional(),
  },
  typed("Send the request as JSON."),
);

type PickFields = { date: unknown; slug: unknown; angleTitle: unknown; draft?: unknown; platforms?: unknown };

export const PickBody = JsonObject.transform((obj) => {
  const fields = { ...obj };
  delete fields.voiceFile;
  return fields as PickFields;
});

const STYLING_MESSAGE ="Styling needs a valid corner, card and padding choice.";
const TOGGLE_MESSAGE = "Icons and logo must be on or off.";
const COLOR_KEYS = ["bg", "text", "accent", "muted"] as const;

const ColorsField = z
  .record(z.string(), z.unknown(), typed("Colours must be hex values like #1a2b3c."))
  .transform((raw, ctx) => {
    const colors: Partial<Colors> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (!(COLOR_KEYS as readonly string[]).includes(k)) return fail(ctx, `Unknown colour "${k}".`);
      if (v === undefined || v === "") continue;
      if (typeof v !== "string" || !HEX_RE.test(v)) return fail(ctx, `Colour "${k}" must be a hex value like #1a2b3c.`);
      colors[k as keyof Colors] = v;
    }
    return colors;
  });

export const DeckBody = z.object(
  {
    date: DateField,
    topic: text(300, "Please type a topic of up to 300 characters."),
    angle: text(ANGLE_MAX, `Please type an angle title of up to ${ANGLE_MAX} characters.`),
    channel: z.enum(CHANNELS, choice(`Channel must be one of: ${CHANNELS.join(", ")}.`)),
    theme: z.enum(THEME_NAMES, choice(`Theme must be one of: ${THEME_NAMES.join(", ")}.`)).optional(),
    styling: z
      .object(
        {
          corner: z.enum(CORNERS, choice(STYLING_MESSAGE)),
          card: z.enum(CARDS, choice(STYLING_MESSAGE)),
          padding: z.enum(PADDINGS, choice(STYLING_MESSAGE)),
        },
        typed(STYLING_MESSAGE),
      )
      .optional(),
    iconsOn: z.boolean(typed(TOGGLE_MESSAGE)).optional(),
    logoOn: z.boolean(typed(TOGGLE_MESSAGE)).optional(),
    colors: ColorsField.optional(),
  },
  typed("Send the deck details as JSON."),
);

export const RenderBody = z.object(
  { date: DateField, channel: PlatformField, week: WeekField.optional() },
  typed("Send the date and channel as JSON."),
);

export const WeekQuery = z.object({ week: WeekField.optional() });

function inWeek(week: string, date: unknown, ctx: z.RefinementCtx): string | undefined {
  try {
    return assertDateInWeek(week, date as string);
  } catch (err) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: messageOf(err, "Invalid date.") });
    return undefined;
  }
}

export const WeekRegenerateBody = z
  .object(
    {
      week: WeekField,
      date: z.unknown(),
      channel: z.unknown(),
      platform: z.unknown(),
      length: Length.optional(),
      feedback: z
        .string(typed("feedback must be a string up to 1000 characters."))
        .max(1000, "feedback must be a string up to 1000 characters.")
        .optional(),
      format: Format.optional(),
      reviewRequired: z.boolean(typed("reviewRequired must be a boolean.")).optional(),
    },
    typed("Send the request as JSON."),
  )
  .transform((b, ctx) => {
    const date = inWeek(b.week, b.date, ctx);
    if (date === undefined) return z.NEVER;
    let channel: string;
    try {
      channel = assertPlatform(b.channel ?? b.platform);
    } catch (err) {
      return fail(ctx, messageOf(err, "Invalid channel."));
    }
    const { length, feedback, format, reviewRequired } = b;
    return { week: b.week, date, channel, opts: defined({ length, feedback, format, reviewRequired }) };
  });

const BRIEF_REQUIRED = "A campaign brief (string or object with goal) is required.";
const BriefText = z.string().trim().min(1, BRIEF_REQUIRED).max(GOAL_MAX, tooLong("The brief", GOAL_MAX));
const briefString = (field: string, max: number) =>
  z.string(typed(`brief.${field} must be a string.`)).max(max, tooLong(field, max)).optional();
const BriefObject = z
  .object(
    {
      goal: z
        .string(typed(BRIEF_REQUIRED))
        .refine((g) => g.trim() !== "", BRIEF_REQUIRED)
        .refine((g) => g.length <= GOAL_MAX, tooLong("goal", GOAL_MAX)),
      audience: briefString("audience", SHORT_MAX),
      cta: briefString("cta", SHORT_MAX),
      topic: briefString("topic", TOPIC_MAX),
      angle: briefString("angle", ANGLE_MAX),
      link: z
        .string(typed("brief.link must be a string."))
        .max(LINK_MAX, tooLong("link", LINK_MAX))
        .refine((v) => {
          const t = v.trim();
          if (!t) return true;
          try {
            const url = new URL(t);
            return url.protocol === "http:" || url.protocol === "https:";
          } catch {
            return false;
          }
        }, "brief.link must be a valid http or https URL.")
        .optional(),
      format: z.enum(["text", "carousel"], choice("brief.format must be text or carousel.")).optional(),
      review_required: z.boolean(typed("brief.review_required must be a boolean.")).optional(),
      key_points: z
        .union([z.string(), z.array(z.string())], choice("brief.key_points must be a string or an array of strings."))
        .optional(),
    },
    typed(BRIEF_REQUIRED),
  )
  .strict()
  .superRefine((b, ctx) => {
    const points = Array.isArray(b.key_points) ? b.key_points.join("") : (b.key_points ?? "");
    if (points.length > KEY_POINTS_MAX) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: tooLong("key_points", KEY_POINTS_MAX), path: ["key_points"] });
    }
  });

const Brief = z.unknown().transform((raw, ctx): WeekBriefInput | string => {
  const parsed = typeof raw === "string" ? BriefText.safeParse(raw) : BriefObject.safeParse(raw);
  if (!parsed.success) return fail(ctx, parsed.error.issues[0]?.message ?? BRIEF_REQUIRED);
  return parsed.data as WeekBriefInput | string;
});

export const WeekPostBody = z
  .object(
    {
      week: WeekField,
      action: z.enum(["all", "pillar", "posts"], choice('action must be "all", "pillar", or "posts".')).default("all"),
      brief: z.unknown(),
      confirmReplace: z.boolean(typed("confirmReplace must be a boolean.")).optional(),
      length: Length.optional(),
      format: Format.optional(),
      concurrency: z
        .number(typed("concurrency must be a positive integer."))
        .int("concurrency must be a positive integer.")
        .min(1, "concurrency must be a positive integer.")
        .optional(),
      reviewRequired: z.boolean(typed("reviewRequired must be a boolean.")).optional(),
      dayFormats: z.record(z.string(), Format, typed("dayFormats must be an object.")).optional(),
      dayAngles: z
        .record(
          z.string(),
          z.string(typed("Each angle in dayAngles must be a string.")).max(ANGLE_MAX, tooLong("Each angle in dayAngles", ANGLE_MAX)),
          typed("dayAngles must be an object."),
        )
        .optional(),
    },
    typed("Send the request as JSON."),
  )
  .transform((b, ctx) => {
    for (const d of [...Object.keys(b.dayFormats ?? {}), ...Object.keys(b.dayAngles ?? {})]) {
      if (inWeek(b.week, d, ctx) === undefined) return z.NEVER;
    }
    const { length, format, concurrency, reviewRequired, dayFormats, dayAngles } = b;
    const postOpts = defined({ length, format, concurrency, reviewRequired, dayFormats, dayAngles });
    if (b.action === "posts") return { week: b.week, action: b.action, postOpts };
    const brief = Brief.safeParse(b.brief);
    if (!brief.success) return fail(ctx, brief.error.issues[0]?.message ?? BRIEF_REQUIRED);
    return {
      week: b.week,
      action: b.action,
      brief: brief.data,
      postOpts,
      ...(b.confirmReplace !== undefined ? { confirmReplace: b.confirmReplace } : {}),
    };
  });

const PATCH_MISSING = "Provide either pillar or date + channel with fields to update.";

export const WeekPatchBody = z
  .object(
    {
      week: WeekField,
      pillar: z
        .string(typed("pillar must be a non-empty string."))
        .refine((p) => p.trim() !== "", "pillar must be a non-empty string.")
        .refine((p) => p.length <= PILLAR_MAX, tooLong("pillar", PILLAR_MAX))
        .optional(),
      date: z.unknown(),
      channel: z.unknown(),
      platform: z.unknown(),
      status: z.enum(POST_STATUSES, choice(`status must be one of: ${POST_STATUSES.join(", ")}.`)).optional(),
      review_required: z.boolean(typed("review_required must be a boolean.")).optional(),
      health_claim_override: z.boolean(typed("health_claim_override must be a boolean.")).optional(),
      edit_rating: z
        .preprocess(
          convertLegacyEditRating,
          z
            .number(typed("edit_rating must be an integer from 1 to 5, or null."))
            .int("edit_rating must be an integer from 1 to 5, or null.")
            .min(1, "edit_rating must be an integer from 1 to 5, or null.")
            .max(5, "edit_rating must be an integer from 1 to 5, or null.")
            .transform((n) => n as EditRatingNumber),
        )
        .nullable()
        .optional(),
      rendered: z.boolean(typed("rendered must be a boolean.")).optional(),
      format: Format.optional(),
      body: z.string(typed("body must be a string.")).max(POST_TEXT_MAX, tooLong("body", POST_TEXT_MAX)).optional(),
    },
    typed("Send the request as JSON."),
  )
  .transform((b, ctx) => {
    if (b.pillar !== undefined) return { kind: "pillar" as const, week: b.week, pillar: b.pillar };
    const channel = b.channel ?? b.platform;
    if (b.date === undefined && channel === undefined) return fail(ctx, PATCH_MISSING);
    const date = inWeek(b.week, b.date, ctx);
    if (date === undefined) return z.NEVER;
    let platform: string;
    try {
      platform = assertPlatform(channel);
    } catch (err) {
      return fail(ctx, messageOf(err, "Invalid channel."));
    }
    const { status, review_required, health_claim_override, edit_rating, rendered, format, body } = b;
    const patch: WeekPostPatch = defined({ status, review_required, health_claim_override, edit_rating, rendered, format, body });
    return { kind: "post" as const, week: b.week, date, platform, patch };
  });

export const IconsQuery = z.object({ q: z.string().max(60, "The search text is too long.").default("") });

export const PerfUpsertBody = z
  .object({
    post_id: z.string().trim().min(1).optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD.").optional(),
    platform: z.enum(PLATFORMS).optional(),
    topic: z.string().optional(),
    format: Format.optional(),
    length: Length.optional(),
    variant: z.number().int().min(1).max(9).optional(),
    minutes: z.number().finite().min(0).nullable().optional(),
    edit_rating: z
      .preprocess(
        convertLegacyEditRating,
        z
          .number(typed("edit_rating must be an integer from 1 to 5, or null."))
          .int("edit_rating must be an integer from 1 to 5, or null.")
          .min(1, "edit_rating must be an integer from 1 to 5, or null.")
          .max(5, "edit_rating must be an integer from 1 to 5, or null.")
          .transform((n) => n as EditRatingNumber),
      )
      .nullable()
      .optional(),
    reach: z.number().finite().min(0).nullable().optional(),
    followers: z.number().finite().min(0).nullable().optional(),
  })
  .strict()
  .refine((v) => Boolean(v.post_id || (v.date && v.platform)), {
    message: "Provide post_id, or both date and platform.",
  })
  .transform((v) => ({ ...v, post_id: v.post_id ?? `${v.date}-${v.platform}` }));
