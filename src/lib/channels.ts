// Single source of truth for per-channel limits. The linter, prompts and any feature that
// produces post text or hashtags must read limits from here, never hardcode them.

export type Platform = "linkedin" | "instagram" | "facebook";
export type Length = "short" | "medium" | "long";

/** Characters visible before "see more". null means no fixed hook limit. */
export const HOOK_LIMIT: Record<Platform, number | null> = { linkedin: 200, instagram: 125, facebook: null };

/** Platform hard cap on the whole post, in characters. null means no cap in the app. */
export const HARD_MAX: Record<Platform, number | null> = { linkedin: 3000, instagram: 2200, facebook: null };

/** Allowed number of hashtags per post. */
export const HASHTAG_RANGE: Record<Platform, { min: number; max: number }> = {
  linkedin: { min: 0, max: 3 },
  instagram: { min: 3, max: 5 },
  facebook: { min: 0, max: 2 },
};

/** Body length per tier. LinkedIn and Instagram count characters, Facebook counts words. */
export const BODY_RANGES: Record<Platform, Record<Length, [number, number]>> = {
  linkedin: { short: [300, 600], medium: [600, 1300], long: [1300, 2000] },
  instagram: { short: [80, 150], medium: [150, 600], long: [600, 1200] },
  facebook: { short: [20, 50], medium: [50, 150], long: [150, 300] },
};

export const UNIT: Record<Platform, "characters" | "words"> = {
  linkedin: "characters",
  instagram: "characters",
  facebook: "words",
};

/** Prompt phrase for the hashtag rule, such as "0 to 3 hashtags". */
export function hashtagRule(platform: Platform): string {
  const { min, max } = HASHTAG_RANGE[platform];
  return `${min} to ${max} hashtags`;
}

/**
 * Normalises model-suggested hashtags to `#word`, drops empties and duplicates, and caps the list
 * at the platform maximum. Returns fewer than the minimum if the input has too few usable tags.
 */
export function fitHashtags(platform: Platform, tags: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const word = String(raw).replace(/[^\p{L}\p{N}_]/gu, "");
    if (!word || seen.has(word.toLowerCase())) continue;
    seen.add(word.toLowerCase());
    out.push(`#${word}`);
    if (out.length === HASHTAG_RANGE[platform].max) break;
  }
  return out;
}
