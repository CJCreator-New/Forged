import { promises as fs } from "node:fs";
import { isEnoent } from "./fs-utils";
import { withFileLock, writeFileAtomic } from "./atomic";
import { assertDate, assertPlatform, assertVariantIndex } from "./daily";
import { ValidationError } from "../http/errors";
import { parseLogMarkdown, updateLogMarkdown, type LogEntry } from "./log-codec";
import { claimedPostIds, findPostMetadata, scanPostMetadata, type PostMetadata } from "./log-scan";
import { resolveContentPath } from "./paths";
import type { UnreadableFile } from "../schemas/post";
import type { PostLength } from "./posts";
import { convertLegacyEditRating, type EditRating, type EditRatingNumber } from "../schemas/enums";

export { LOG_COLUMNS, formatLogMarkdown, parseLogMarkdown, updateLogMarkdown, type LogEntry } from "./log-codec";
export {
  collectPostMetadata,
  findPostMetadata,
  scanPostMetadata,
  type PostMetadataScanResult,
} from "./log-scan";

export const LOG_FILE = "log.md";

export interface UpsertLogInput {
  post_id: string;
  date?: string;
  platform?: string;
  topic?: string;
  format?: "text" | "carousel";
  length?: PostLength;
  variant?: number;
  minutes?: number | null;
  edit_rating?: EditRatingNumber | EditRating | null;
  reach?: number | null;
  followers?: number | null;
}

const LENGTHS: readonly string[] = ["short", "medium", "long"];

async function readLogRaw(): Promise<string> {
  const file = resolveContentPath(LOG_FILE);
  try {
    return await fs.readFile(file, "utf8");
  } catch (err) {
    if (isEnoent(err)) return "";
    throw err;
  }
}

export async function readLog(): Promise<LogEntry[]> {
  return parseLogMarkdown(await readLogRaw());
}

async function writeLog(
  entries: readonly LogEntry[],
  existingRaw: string,
  previousIds?: ReadonlyMap<string, string>,
): Promise<void> {
  await writeFileAtomic(resolveContentPath(LOG_FILE), updateLogMarkdown(existingRaw, entries, previousIds));
}

function withLogLock<T>(fn: () => Promise<T>): Promise<T> {
  return withFileLock(resolveContentPath(LOG_FILE), fn);
}

function mergedRating(meta: PostMetadata | undefined, logged: EditRatingNumber | null | undefined): EditRatingNumber | null {
  return meta?.edit_rating ?? (meta?.rating_cleared ? null : (logged ?? null));
}

export async function mergedLog(): Promise<LogEntry[]> {
  return (await syncedLog()).entries;
}

export async function syncedLog(): Promise<{ entries: LogEntry[]; unreadable: UnreadableFile[] }> {
  const [existing, scan] = await Promise.all([readLog(), scanPostMetadata()]);
  const { posts, unreadable } = scan;
  const byId = new Map<string, LogEntry>();
  for (const entry of existing) {
    byId.set(entry.post_id, entry);
  }
  const claimedIds = claimedPostIds(scan);

  for (const meta of posts) {
    let prev = byId.get(meta.post_id);
    let matchedKey = meta.post_id;
    if (
      !prev &&
      meta.legacy_post_id &&
      meta.legacy_post_id !== meta.post_id &&
      !claimedIds.has(meta.legacy_post_id)
    ) {
      const legacy = byId.get(meta.legacy_post_id);
      if (legacy) {
        prev = legacy;
        matchedKey = meta.legacy_post_id;
      }
    }
    if (prev) {
      if (matchedKey !== meta.post_id) byId.delete(matchedKey);
      byId.set(meta.post_id, {
        ...prev,
        post_id: meta.post_id,
        date: meta.date,
        platform: meta.platform,
        topic: meta.topic || prev.topic,
        format: meta.format,
        length: meta.length,
        variant: meta.variant,
        edit_rating: mergedRating(meta, prev.edit_rating),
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

  const entries = Array.from(byId.values()).sort((a, b) =>
    a.date.localeCompare(b.date) || a.post_id.localeCompare(b.post_id),
  );
  return { entries, unreadable };
}

export class LogInputError extends ValidationError {}

function asInput<T>(check: () => T): T {
  try {
    return check();
  } catch (err) {
    throw new LogInputError(err instanceof Error ? err.message : String(err));
  }
}

function validateNonNegativeNullable(name: string, value: number | null | undefined): void {
  if (value === undefined || value === null) return;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new LogInputError(`${name} must be a non-negative number or null.`);
  }
}

function inferDateFromPostId(postId: string): string | undefined {
  const match = /^(?:\d{4}-W\d{2}-)?(\d{4}-\d{2}-\d{2})/.exec(postId);
  return match ? match[1] : undefined;
}

function parseInputEditRating(value: unknown): EditRatingNumber | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const converted = convertLegacyEditRating(value);
  if (typeof converted === "number" && Number.isInteger(converted) && converted >= 1 && converted <= 5) {
    return converted as EditRatingNumber;
  }
  throw new LogInputError("edit_rating must be an integer from 1 to 5, or null.");
}

export async function upsertLogEntry(input: UpsertLogInput): Promise<LogEntry> {
  if (typeof input.post_id !== "string" || input.post_id.trim() === "") {
    throw new LogInputError("post_id must be a non-empty string.");
  }
  const postId = input.post_id.trim();

  validateNonNegativeNullable("minutes", input.minutes);
  validateNonNegativeNullable("reach", input.reach);
  validateNonNegativeNullable("followers", input.followers);

  const normalizedEditRating = parseInputEditRating(input.edit_rating);
  if (input.format !== undefined && input.format !== "text" && input.format !== "carousel") {
    throw new LogInputError("format must be text or carousel.");
  }
  if (input.length !== undefined && !LENGTHS.includes(input.length)) {
    throw new LogInputError("length must be short, medium, or long.");
  }
  if (input.variant !== undefined) {
    asInput(() => assertVariantIndex(input.variant));
  }
  if (input.date !== undefined) {
    asInput(() => assertDate(input.date));
  }
  if (input.platform !== undefined) {
    asInput(() => assertPlatform(input.platform));
  }

  return withLogLock(() => upsertLocked(input, postId, normalizedEditRating));
}

async function upsertLocked(
  input: UpsertLogInput,
  postId: string,
  normalizedEditRating: EditRatingNumber | null | undefined,
): Promise<LogEntry> {
  const existingRaw = await readLogRaw();
  const entries = parseLogMarkdown(existingRaw);
  let existingIdx = entries.findIndex((e) => e.post_id === postId);
  let existing = existingIdx >= 0 ? entries[existingIdx] : undefined;
  const dateHint = input.date ?? existing?.date ?? inferDateFromPostId(postId);
  const platformHint = input.platform ?? existing?.platform;
  const meta = await findPostMetadata(postId, { date: dateHint, platform: platformHint });

  const legacyIdx = existing || meta?.post_id !== postId ? -1 : entries.findIndex((e) => e.post_id === meta.legacy_post_id);
  if (legacyIdx >= 0 && !claimedPostIds(await scanPostMetadata()).has(entries[legacyIdx].post_id)) {
    existingIdx = legacyIdx;
    existing = entries[legacyIdx];
  }

  const inferredDate = input.date ?? existing?.date ?? meta?.date ?? dateHint;
  if (!inferredDate) {
    throw new LogInputError("date is required when it cannot be inferred from post_id or content.");
  }
  asInput(() => assertDate(inferredDate));

  const inferredPlatform = input.platform ?? existing?.platform ?? meta?.platform;
  if (!inferredPlatform) {
    throw new LogInputError("platform is required when it cannot be inferred from existing log or content.");
  }
  asInput(() => assertPlatform(inferredPlatform));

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
      normalizedEditRating !== undefined
        ? normalizedEditRating
        : mergedRating(meta, existing?.edit_rating),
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
  await writeLog(updated, existingRaw, existing && new Map([[postId, existing.post_id]]));
  return next;
}

export function resetLog(): Promise<LogEntry[]> {
  return withLogLock(resetLocked);
}

async function resetLocked(): Promise<LogEntry[]> {
  const existingRaw = await readLogRaw();
  const entries = parseLogMarkdown(existingRaw);
  const cleared = entries.map((e) => ({
    ...e,
    minutes: null,
    edit_rating: null,
    reach: null,
    followers: null,
  }));
  await writeLog(cleared, existingRaw);
  return cleared;
}
