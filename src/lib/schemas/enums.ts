export const PLATFORMS = ["linkedin", "instagram", "facebook"] as const;
export type Platform = (typeof PLATFORMS)[number];
export type Channel = Platform;

export const POST_LENGTHS = ["short", "medium", "long"] as const;
export type PostLength = (typeof POST_LENGTHS)[number];

export const POST_STATUSES = ["draft", "reviewed", "rendered", "exported"] as const;
export type PostStatus = (typeof POST_STATUSES)[number];

export const EDIT_RATINGS = ["as-is", "light", "rewrite"] as const;
export type EditRating = (typeof EDIT_RATINGS)[number];

export const POST_FORMATS = ["text", "carousel"] as const;
export type PostFormat = (typeof POST_FORMATS)[number];

export function assertPlatform(value: unknown): Platform {
  if (typeof value !== "string" || !(PLATFORMS as readonly string[]).includes(value)) {
    throw new Error(`Platform must be one of: ${PLATFORMS.join(", ")}.`);
  }
  return value as Platform;
}
