import { promises as fs } from "node:fs";
import { isEnoent } from "./fs-utils";
import { weekPostId } from "../schemas/calendar";
import { normalizeEditRating, POST_LENGTHS, type EditRatingNumber, type PostLength } from "../schemas/enums";
import { parsePostFrontmatter, type UnreadableFile } from "../schemas/post";
import { PLATFORMS, assertDate, dailyDir, type Platform } from "./daily";
import { readMarkdown } from "./markdown";
import { resolveContentPath } from "./paths";
import { toUnreadable } from "./unreadable";
import { assertWeek, listWeekDays, listWeeks, weekPostPath } from "./weeks";

export interface PostMetadata {
  date: string;
  post_id: string;
  legacy_post_id?: string;
  week?: string;
  platform: Platform;
  topic: string;
  format: "text" | "carousel";
  length: PostLength;
  variant: number;
  edit_rating: EditRatingNumber | null;
  rating_cleared: boolean;
}

const LENGTHS: readonly string[] = POST_LENGTHS;

function extractMetadataFromDoc(
  date: string,
  platform: Platform,
  data: Record<string, unknown>,
  week?: string,
): PostMetadata {
  const rawId = typeof data.id === "string" && data.id.trim() ? data.id.trim() : `${date}-${platform}`;
  const post_id = week ? weekPostId(week, rawId) : rawId;
  const legacy_post_id = week ? post_id.slice(week.length + 1) : undefined;
  const topic = typeof data.topic === "string" ? data.topic : "";
  const format = data.format === "carousel" ? "carousel" : "text";
  const length =
    typeof data.length === "string" && LENGTHS.includes(data.length)
      ? (data.length as PostLength)
      : "medium";
  const variant =
    typeof data.variant_index === "number" && Number.isInteger(data.variant_index) && data.variant_index >= 1
      ? data.variant_index
      : 1;
  const edit_rating = normalizeEditRating(data.edit_rating);

  return {
    date,
    post_id,
    ...(legacy_post_id && legacy_post_id !== post_id ? { legacy_post_id } : {}),
    ...(week ? { week } : {}),
    platform,
    topic,
    format,
    length,
    variant,
    edit_rating,
    rating_cleared: data.edit_rating_cleared === true,
  };
}

export interface PostMetadataScanResult {
  posts: PostMetadata[];
  unreadable: UnreadableFile[];
}

function reportUnreadable(rel: string, err: unknown, unreadable?: UnreadableFile[]): void {
  const { file } = toUnreadable(rel, err);
  unreadable?.push(file);
  console.warn(`[log] Problem in post file ${rel}: ${file.error}`);
}

async function readPostMetadata(
  rel: string,
  date: string,
  platform: Platform,
  unreadable?: UnreadableFile[],
  week?: string,
): Promise<PostMetadata | null> {
  try {
    const doc = await readMarkdown(rel);
    try {
      parsePostFrontmatter(doc.data, rel);
    } catch (err) {
      reportUnreadable(rel, err, unreadable);
    }
    return extractMetadataFromDoc(date, platform, doc.data, week);
  } catch (err) {
    if (!isEnoent(err)) reportUnreadable(rel, err, unreadable);
    return null;
  }
}

export async function findPostMetadata(
  postId: string,
  hint?: { date?: string; platform?: string },
): Promise<PostMetadata | undefined> {
  const dateHint = hint?.date;
  if (!dateHint) {
    const { posts } = await scanPostMetadata();
    return posts.find((p) => p.post_id === postId) ?? posts.find((p) => p.legacy_post_id === postId);
  }

  let date: string;
  try {
    date = assertDate(dateHint);
  } catch {
    return undefined;
  }

  const orderedPlatforms: Platform[] =
    hint?.platform && (PLATFORMS as readonly string[]).includes(hint.platform)
      ? [
          hint.platform as Platform,
          ...PLATFORMS.filter((p) => p !== hint.platform),
        ]
      : [...PLATFORMS];

  const dir = dailyDir(date);
  for (const platform of orderedPlatforms) {
    const meta = await readPostMetadata(`${dir}/${platform}.md`, date, platform);
    if (meta && meta.post_id === postId) return meta;
  }

  const weeks = await listWeeks();
  let legacyMatch: PostMetadata | undefined;
  for (const week of weeks) {
    const w = assertWeek(week);
    for (const platform of orderedPlatforms) {
      const meta = await readPostMetadata(weekPostPath(w, date, platform), date, platform, undefined, w);
      if (!meta) continue;
      if (meta.post_id === postId) return meta;
      if (!legacyMatch && meta.legacy_post_id === postId) legacyMatch = meta;
    }
  }

  return legacyMatch;
}

export async function scanPostMetadata(): Promise<PostMetadataScanResult> {
  const byId = new Map<string, PostMetadata>();
  const unreadable: UnreadableFile[] = [];

  let dailyEntries: import("node:fs").Dirent[] = [];
  try {
    dailyEntries = await fs.readdir(resolveContentPath("daily"), { withFileTypes: true });
  } catch (err) {
    if (!isEnoent(err)) throw err;
  }

  for (const entry of dailyEntries) {
    if (!entry.isDirectory()) continue;
    let date: string;
    try {
      date = assertDate(entry.name);
    } catch {
      continue;
    }
    const dir = dailyDir(date);
    for (const platform of PLATFORMS) {
      const meta = await readPostMetadata(`${dir}/${platform}.md`, date, platform, unreadable);
      if (meta) byId.set(meta.post_id, meta);
    }
  }

  const weeks = await listWeeks();
  for (const week of weeks) {
    const w = assertWeek(week);
    const days = await listWeekDays(w);
    for (const date of days) {
      for (const platform of PLATFORMS) {
        const meta = await readPostMetadata(weekPostPath(w, date, platform), date, platform, unreadable, w);
        if (meta) byId.set(meta.post_id, meta);
      }
    }
  }

  return {
    posts: Array.from(byId.values()).sort((a, b) =>
      a.date.localeCompare(b.date) || a.post_id.localeCompare(b.post_id),
    ),
    unreadable,
  };
}

export function claimedPostIds({ posts, unreadable }: PostMetadataScanResult): Set<string> {
  const unreadableDaily = unreadable.map((u) => u.path.replace(/^daily\/([^/]+)\/([^/]+)\.md$/, "$1-$2"));
  return new Set([...posts.map((p) => p.post_id), ...unreadableDaily]);
}

export async function collectPostMetadata(): Promise<PostMetadata[]> {
  return (await scanPostMetadata()).posts;
}
