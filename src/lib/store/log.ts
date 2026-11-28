import { promises as fs } from "node:fs";
import path from "node:path";
import {
  PLATFORMS,
  assertDate,
  assertPlatform,
  assertVariantIndex,
  dailyDir,
  type Platform,
} from "./daily";
import { readMarkdown } from "./markdown";
import { resolveContentPath } from "./paths";
import type { PostLength } from "./posts";
import {
  EDIT_RATINGS,
  assertWeek,
  listWeekDays,
  listWeeks,
  weekPostPath,
  type EditRating,
} from "./weeks";

export const LOG_FILE = "log.md";

// Exact 11 columns from docs/04-architecture-and-prompts.md §9.
export const LOG_COLUMNS = [
  "date",
  "post_id",
  "platform",
  "topic",
  "format",
  "length",
  "variant",
  "minutes",
  "edit_rating",
  "reach",
  "followers",
] as const;

export type LogColumn = (typeof LOG_COLUMNS)[number];

export interface LogEntry {
  date: string;
  post_id: string;
  platform: Platform | string;
  topic: string;
  format: "text" | "carousel" | string;
  length: PostLength | string;
  variant: number;
  minutes: number | null;
  edit_rating: EditRating | null;
  reach: number | null;
  followers: number | null;
}

export interface UpsertLogInput {
  post_id: string;
  date?: string;
  platform?: string;
  topic?: string;
  format?: "text" | "carousel";
  length?: PostLength;
  variant?: number;
  minutes?: number | null;
  edit_rating?: EditRating | null;
  reach?: number | null;
  followers?: number | null;
}

interface PostMetadata {
  date: string;
  post_id: string;
  platform: Platform;
  topic: string;
  format: "text" | "carousel";
  length: PostLength;
  variant: number;
  edit_rating: EditRating | null;
}

const LENGTHS: readonly string[] = ["short", "medium", "long"];

function escapeCell(value: string): string {
  return value.replace(/\r?\n/g, " ").replace(/\|/g, "\\|").trim();
}

function unescapeCell(value: string): string {
  return value.replace(/\\\|/g, "|").trim();
}

function splitRow(line: string): string[] {
  const trimmed = line.trim();
  const inner = trimmed.startsWith("|") ? trimmed.slice(1) : trimmed;
  const body = inner.endsWith("|") ? inner.slice(0, -1) : inner;

  const cells: string[] = [];
  let current = "";
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === "\\" && i + 1 < body.length && body[i + 1] === "|") {
      current += "\\|";
      i++;
    } else if (ch === "|") {
      cells.push(unescapeCell(current));
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(unescapeCell(current));
  return cells;
}

function parseNullableNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === "" || trimmed === "-") return null;
  const normalized = trimmed.replace(/,/g, "");
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

function parseEditRating(raw: string): EditRating | null {
  const trimmed = raw.trim();
  if (trimmed === "" || trimmed === "-") return null;
  if ((EDIT_RATINGS as readonly string[]).includes(trimmed)) {
    return trimmed as EditRating;
  }
  return null;
}

function formatNullableNumber(value: number | null): string {
  return value === null || !Number.isFinite(value) ? "" : String(value);
}

function formatLogMarkdown(entries: readonly LogEntry[]): string {
  const header = `| ${LOG_COLUMNS.join(" | ")} |`;
  const separator = `| ${LOG_COLUMNS.map(() => "---").join(" | ")} |`;
  const rows = entries.map((e) => {
    const cells = [
      escapeCell(e.date),
      escapeCell(e.post_id),
      escapeCell(String(e.platform)),
      escapeCell(e.topic),
      escapeCell(String(e.format)),
      escapeCell(String(e.length)),
      String(e.variant),
      formatNullableNumber(e.minutes),
      e.edit_rating ?? "",
      formatNullableNumber(e.reach),
      formatNullableNumber(e.followers),
    ];
    return `| ${cells.join(" | ")} |`;
  });

  return ["# Performance Log", "", header, separator, ...rows, ""].join("\n");
}

function isSeparatorRow(cells: string[]): boolean {
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c.trim()));
}

export function parseLogMarkdown(markdown: string): LogEntry[] {
  const lines = markdown.split(/\r?\n/);
  let headerIndex = -1;
  let columnMap: number[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line.startsWith("|")) continue;
    const cells = splitRow(line).map((c) => c.toLowerCase());
    if (cells.includes("date") && cells.includes("post_id")) {
      headerIndex = i;
      columnMap = LOG_COLUMNS.map((col) => cells.indexOf(col));
      break;
    }
  }

  if (headerIndex === -1) return [];

  const entries: LogEntry[] = [];
  for (let i = headerIndex + 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line.startsWith("|")) {
      if (entries.length > 0 && line === "") break;
      continue;
    }
    const cells = splitRow(line);
    if (isSeparatorRow(cells)) continue;

    const get = (colIdx: number): string => {
      const pos = columnMap[colIdx];
      return pos >= 0 && pos < cells.length ? cells[pos] : "";
    };

    const date = get(0);
    const post_id = get(1);
    if (!date && !post_id) continue;

    const variantNum = parseNullableNumber(get(6));
    entries.push({
      date,
      post_id,
      platform: get(2),
      topic: get(3),
      format: get(4) || "text",
      length: get(5) || "medium",
      variant: variantNum !== null && variantNum >= 1 ? Math.trunc(variantNum) : 1,
      minutes: parseNullableNumber(get(7)),
      edit_rating: parseEditRating(get(8)),
      reach: parseNullableNumber(get(9)),
      followers: parseNullableNumber(get(10)),
    });
  }

  return entries;
}

export async function readLog(): Promise<LogEntry[]> {
  const file = resolveContentPath(LOG_FILE);
  let raw: string;
  try {
    raw = await fs.readFile(file, "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }
  return parseLogMarkdown(raw);
}

export async function writeLog(entries: readonly LogEntry[]): Promise<void> {
  const file = resolveContentPath(LOG_FILE);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, formatLogMarkdown(entries), "utf8");
}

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

/** Collects post metadata from both content/daily/ and content/weeks/. */
export async function collectPostMetadata(): Promise<PostMetadata[]> {
  const byId = new Map<string, PostMetadata>();

  // 1. Scan content/daily/YYYY-MM-DD/<platform>.md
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

  // 2. Scan content/weeks/YYYY-Www/days/YYYY-MM-DD/<platform>.md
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

/**
 * Syncs post metadata from content/daily/ and content/weeks/ into content/log.md,
 * preserving any existing performance metrics (minutes, edit_rating, reach, followers).
 */
export async function syncLogFromContent(): Promise<LogEntry[]> {
  const [existing, posts] = await Promise.all([readLog(), collectPostMetadata()]);
  const byId = new Map<string, LogEntry>();
  for (const entry of existing) {
    byId.set(entry.post_id, entry);
  }

  for (const meta of posts) {
    const prev = byId.get(meta.post_id);
    if (prev) {
      byId.set(meta.post_id, {
        ...prev,
        date: meta.date,
        platform: meta.platform,
        topic: meta.topic || prev.topic,
        format: meta.format,
        length: meta.length,
        variant: meta.variant,
        edit_rating: prev.edit_rating ?? meta.edit_rating,
      });
    } else {
      byId.set(meta.post_id, {
        date: meta.date,
        post_id: meta.post_id,
        platform: meta.platform,
        topic: meta.topic,
        format: meta.format,
        length: meta.length,
        variant: meta.variant,
        minutes: null,
        edit_rating: meta.edit_rating,
        reach: null,
        followers: null,
      });
    }
  }

  const merged = Array.from(byId.values()).sort((a, b) =>
    a.date.localeCompare(b.date) || a.post_id.localeCompare(b.post_id),
  );
  await writeLog(merged);
  return merged;
}

function validateNonNegativeNullable(name: string, value: number | null | undefined): void {
  if (value === undefined || value === null) return;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new Error(`${name} must be a non-negative number or null.`);
  }
}

export async function upsertLogEntry(input: UpsertLogInput): Promise<LogEntry> {
  if (typeof input.post_id !== "string" || input.post_id.trim() === "") {
    throw new Error("post_id must be a non-empty string.");
  }
  const postId = input.post_id.trim();

  validateNonNegativeNullable("minutes", input.minutes);
  validateNonNegativeNullable("reach", input.reach);
  validateNonNegativeNullable("followers", input.followers);

  if (
    input.edit_rating !== undefined &&
    input.edit_rating !== null &&
    !(EDIT_RATINGS as readonly string[]).includes(input.edit_rating)
  ) {
    throw new Error(`edit_rating must be one of: ${EDIT_RATINGS.join(", ")}, or null.`);
  }
  if (input.format !== undefined && input.format !== "text" && input.format !== "carousel") {
    throw new Error("format must be text or carousel.");
  }
  if (input.length !== undefined && !LENGTHS.includes(input.length)) {
    throw new Error("length must be short, medium, or long.");
  }
  if (input.variant !== undefined) {
    assertVariantIndex(input.variant);
  }
  if (input.date !== undefined) {
    assertDate(input.date);
  }
  if (input.platform !== undefined) {
    assertPlatform(input.platform);
  }

  const [entries, posts] = await Promise.all([readLog(), collectPostMetadata()]);
  const existingIdx = entries.findIndex((e) => e.post_id === postId);
  const existing = existingIdx >= 0 ? entries[existingIdx] : undefined;
  const meta = posts.find((p) => p.post_id === postId);

  const inferredDate =
    input.date ?? existing?.date ?? meta?.date ?? (/^\d{4}-\d{2}-\d{2}/.test(postId) ? postId.slice(0, 10) : undefined);
  if (!inferredDate) {
    throw new Error("date is required when it cannot be inferred from post_id or content.");
  }
  assertDate(inferredDate);

  const inferredPlatform = input.platform ?? existing?.platform ?? meta?.platform;
  if (!inferredPlatform) {
    throw new Error("platform is required when it cannot be inferred from existing log or content.");
  }
  assertPlatform(inferredPlatform);

  const next: LogEntry = {
    date: inferredDate,
    post_id: postId,
    platform: inferredPlatform,
    topic: input.topic ?? (meta?.topic || existing?.topic || ""),
    format: input.format ?? meta?.format ?? existing?.format ?? "text",
    length: input.length ?? meta?.length ?? existing?.length ?? "medium",
    variant: input.variant ?? meta?.variant ?? existing?.variant ?? 1,
    minutes: input.minutes !== undefined ? input.minutes : (existing?.minutes ?? null),
    edit_rating:
      input.edit_rating !== undefined
        ? input.edit_rating
        : (existing?.edit_rating ?? meta?.edit_rating ?? null),
    reach: input.reach !== undefined ? input.reach : (existing?.reach ?? null),
    followers: input.followers !== undefined ? input.followers : (existing?.followers ?? null),
  };

  const updated = [...entries];
  if (existingIdx >= 0) {
    updated[existingIdx] = next;
  } else {
    updated.push(next);
  }

  updated.sort((a, b) => a.date.localeCompare(b.date) || a.post_id.localeCompare(b.post_id));
  await writeLog(updated);
  return next;
}

/**
 * Clears performance metric columns (minutes, edit_rating, reach, followers) in content/log.md
 * without touching content/daily/ or content/weeks/.
 */
export async function resetLog(): Promise<LogEntry[]> {
  const entries = await readLog();
  const cleared = entries.map((e) => ({
    ...e,
    minutes: null,
    edit_rating: null,
    reach: null,
    followers: null,
  }));
  await writeLog(cleared);
  return cleared;
}
