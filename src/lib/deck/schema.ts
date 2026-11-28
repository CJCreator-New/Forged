import { z } from "zod";
import { DEFAULT_THEME, HEX_RE, THEME_NAMES } from "./themes";
import { CARDS, CORNERS, DEFAULT_STYLING, PADDINGS } from "./styling";

export const SLIDE_TYPES = ["cover", "point", "stat", "quote", "cta"] as const;
export const CHANNELS = ["linkedin", "instagram", "facebook"] as const;
export type Channel = (typeof CHANNELS)[number];

export const CHANNEL_SIZES: Record<Channel, { w: number; h: number }> = {
  linkedin: { w: 1080, h: 1350 },
  instagram: { w: 1080, h: 1350 },
  facebook: { w: 1080, h: 1350 },
};

const hex = z.string().regex(HEX_RE, "must be a hex colour like #1a2b3c");

export const slideSchema = z.object({
  type: z.enum(SLIDE_TYPES),
  title: z.string().max(60, "must be 60 characters or fewer"),
  body: z.string().refine((s) => s.split("\n").length <= 3, "must have at most 3 lines"),
  icon: z.string().nullable(),
});

export const deckSchema = z
  .object({
    deck_id: z.string().min(1),
    channel: z.enum(CHANNELS),
    size: z.object({ w: z.number(), h: z.number() }),
    theme: z.enum(THEME_NAMES).default(DEFAULT_THEME),
    colors: z.object({ bg: hex, text: hex, accent: hex, muted: hex }),
    styling: z
      .object({
        corner: z.enum(CORNERS),
        card: z.enum(CARDS),
        padding: z.enum(PADDINGS),
      })
      .default(DEFAULT_STYLING),
    icons_on: z.boolean().default(false),
    logo_on: z.boolean().default(false),
    slides: z
      .array(slideSchema)
      .min(7, "must have at least 7 slides")
      .max(10, "must have at most 10 slides"),
  })
  .superRefine((deck, ctx) => {
    const expected = CHANNEL_SIZES[deck.channel];
    if (deck.size.w !== expected.w || deck.size.h !== expected.h) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["size"],
        message: `must be ${expected.w} x ${expected.h} for ${deck.channel}`,
      });
    }
    if (deck.slides.length > 0 && deck.slides[0].type !== "cover") {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["slides", 0, "type"], message: "the first slide must be a cover" });
    }
    const last = deck.slides.length - 1;
    if (last >= 0 && deck.slides[last].type !== "cta") {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["slides", last, "type"], message: "the last slide must be a cta" });
    }
  });

export type Slide = z.infer<typeof slideSchema>;
export type Deck = z.infer<typeof deckSchema>;
export type DeckResult = { ok: true; deck: Deck } | { ok: false; errors: string[] };

function describePath(path: (string | number)[]): string {
  if (path.length === 0) return "Deck";
  const parts: string[] = [];
  for (let i = 0; i < path.length; i++) {
    const p = path[i];
    if (p === "slides" && typeof path[i + 1] === "number") {
      parts.push(`Slide ${(path[i + 1] as number) + 1}`);
      i++;
    } else {
      parts.push(String(p));
    }
  }
  return parts.join(" ");
}

export function validateDeck(input: unknown): DeckResult {
  const result = deckSchema.safeParse(input);
  if (result.success) return { ok: true, deck: result.data };
  const errors = result.error.issues.map((issue) => {
    if (issue.code === "invalid_enum_value") {
      return `${describePath(issue.path)} must be one of: ${issue.options.join(", ")}.`;
    }
    return `${describePath(issue.path)}: ${issue.message}.`;
  });
  return { ok: false, errors };
}

export function parseDeckJson(text: string): DeckResult {
  const stripped = text
    .trim()
    .replace(/^```[a-zA-Z]*\s*\n?/, "")
    .replace(/\n?```\s*$/, "")
    .trim();
  let data: unknown;
  try {
    data = JSON.parse(stripped);
  } catch {
    return { ok: false, errors: ["The deck text is not valid JSON. Return only the JSON object for the deck."] };
  }
  return validateDeck(data);
}
