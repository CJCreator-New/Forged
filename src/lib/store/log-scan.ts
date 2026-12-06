import { promises as fs } from "node:fs";
import { EDIT_RATINGS, POST_LENGTHS, type EditRating, type PostLength } from "../schemas/enums";
import { PLATFORMS, assertDate, dailyDir, type Platform } from "./daily";
import { readMarkdown } from "./markdown";
import { resolveContentPath } from "./paths";
import { assertWeek, listWeekDays, listWeeks, weekPostPath } from "./weeks";

export interface PostMetadata {
  date: string;
  post_id: string;
  platform: Platform;
  topic: string;
  format: "text" | "carousel";
  length: PostLength;
  variant: number;
  edit_rating: EditRating | null;
}

const LENGTHS: readonly string[] = POST_LENGTHS;

function extractMetadataFromDoc(
  date: string,
  platform: Platform,
  data: Record<string, unknown>,
): PostMetadata {
  const post_id = typeof data.id === "string" && data.id.trim() ? data.id.trim() : `${date}-${platform}`;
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
  const edit_rating =
    typeof data.edit_rating === "string" && (EDIT_RATINGS as readonly string[]).includes(data.edit_rating)
      ? (data.edit_rating as EditRating)
      : null;

  return {
    date,
    post_id,
    platform,
    topic,
    format,
    length,
    variant,
    edit_rating,
  };
}

export async function collectPostMetadata(): Promise<PostMetadata[]> {
  const byId = new Map<string, PostMetadata>();

  let dailyEntries: import("node:fs").Dirent[] = [];
  try {
    dailyEntries = await fs.readdir(resolveContentPath("daily"), { withFileTypes: true });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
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
      const rel = `${dir}/${platform}.md`;
      try {
        const doc = await readMarkdown(rel);
        const meta = extractMetadataFromDoc(date, platform, doc.data);
        byId.set(meta.post_id, meta);
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
      }
    }
  }

  const weeks = await listWeeks();
  for (const week of weeks) {
    const w = assertWeek(week);
    const days = await listWeekDays(w);
    for (const date of days) {
      for (const platform of PLATFORMS) {
        const rel = weekPostPath(w, date, platform);
        try {
          const doc = await readMarkdown(rel);
          const meta = extractMetadataFromDoc(date, platform, doc.data);
          byId.set(meta.post_id, meta);
        } catch (err) {
          if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
        }
      }
    }
  }

  return Array.from(byId.values()).sort((a, b) =>
    a.date.localeCompare(b.date) || a.post_id.localeCompare(b.post_id),
  );
}
