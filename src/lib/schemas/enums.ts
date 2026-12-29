export const PLATFORMS = ["linkedin", "instagram", "facebook"] as const;
export type Platform = (typeof PLATFORMS)[number];
export type Channel = Platform;

export const POST_LENGTHS = ["short", "medium", "long"] as const;
export type PostLength = (typeof POST_LENGTHS)[number];

export const POST_STATUSES = ["draft", "reviewed", "rendered", "exported"] as const;
export type PostStatus = (typeof POST_STATUSES)[number];

export const EDIT_RATINGS = ["as-is", "light", "rewrite"] as const;
export type EditRating = (typeof EDIT_RATINGS)[number];

export const EDIT_RATING_SCALE = [1, 2, 3, 4, 5] as const;
export type EditRatingNumber = (typeof EDIT_RATING_SCALE)[number];

const LEGACY_EDIT_RATING_MAP: Record<EditRating, EditRatingNumber> = {
  "as-is": 5,
  light: 3,
  rewrite: 1,
};

export function convertLegacyEditRating(value: unknown): unknown {
  if (typeof value === "string" && value in LEGACY_EDIT_RATING_MAP) {
    return LEGACY_EDIT_RATING_MAP[value as EditRating];
  }
  return value;
}

export function normalizeEditRating(value: unknown): EditRatingNumber | null {
  if (typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5) {
    return value as EditRatingNumber;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "" || trimmed === "-") return null;
    if (trimmed in LEGACY_EDIT_RATING_MAP) {
      return LEGACY_EDIT_RATING_MAP[trimmed as EditRating];
    }
    if (/^[1-5]$/.test(trimmed)) {
      return Number(trimmed) as EditRatingNumber;
    }
  }
  return null;
}

export const POST_FORMATS = ["text", "carousel"] as const;
export type PostFormat = (typeof POST_FORMATS)[number];

export function assertPlatform(value: unknown): Platform {
  if (typeof value !== "string" || !(PLATFORMS as readonly string[]).includes(value)) {
    throw new Error(`Platform must be one of: ${PLATFORMS.join(", ")}.`);
  }
  return value as Platform;
}
