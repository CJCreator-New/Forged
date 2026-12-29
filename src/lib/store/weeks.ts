import { promises as fs } from "node:fs";
import matter from "gray-matter";
import type { Deck } from "../deck";
import { assertWeek } from "../schemas/calendar";
import {
  convertLegacyEditRating,
  normalizeEditRating,
  type EditRatingNumber,
  POST_LENGTHS,
  POST_STATUSES,
  type EditRating,
  type PostFormat,
  type PostLength,
  type PostStatus,
} from "../schemas/enums";
import { parseFrontmatter, parsePostFrontmatter, setEditRating, type UnreadableFile } from "../schemas/post";
import {
  BriefFrontmatterSchema,
  PillarFrontmatterSchema,
  type WeekBriefDoc,
  type WeekDayDeckEntry,
  type WeekDayPostEntry,
  type WeekDayState,
  type WeekPillarDoc,
  type WeekState,
} from "../schemas/week";
import { PLATFORMS, assertDate, assertPlatform } from "./daily";
import { withFileLock, writeFileAtomic } from "./atomic";
import { postTextHash } from "./decks";
import { isEnoent, pathExists } from "./fs-utils";
import { ConflictError, NotFoundError } from "../http/errors";
import { formatMarkdown, readMarkdown, updateMarkdown, writeMarkdown, type MarkdownDoc } from "./markdown";
import { resolveContentPath } from "./paths";
import { isYamlError, throwUnreadable, toUnreadable } from "./unreadable";
import type { PostDoc } from "./posts";
import {
  briefFrontmatter,
  formatBriefBody,
  formatPillarBody,
  pillarFrontmatter,
  type WeekBriefInput,
  type WeekPillarInput,
} from "./week-format";
import { briefBackupPath, briefPath, pillarBackupPath, pillarPath, weekDeckPath, weekDir, weekPostPath, weekRawPath } from "./week-paths";

export { assertDateInWeek, assertWeek, getWeekDates } from "../schemas/calendar";
export { EDIT_RATINGS, type EditRating } from "../schemas/enums";
export type { WeekBriefInput } from "./week-format";
export { weekPostPath } from "./week-paths";

export interface WeekPostInput {
  week: string;
  date: string;
  platform: string;
  topic: string;
  angle: string;
  format?: PostFormat;
  model: string;
  body: string;
  length: PostLength;
  humanised: boolean;
  reviewRequired?: boolean;
  status?: PostStatus;
  editRating?: EditRatingNumber | EditRating | null;
  rendered?: boolean;
  created?: string;
  rawBody?: string;
  lint?: { hard: string[]; soft: string[] };
}

export interface WeekPostPatch {
  status?: PostStatus;
  review_required?: boolean;
  health_claim_override?: boolean;
  edit_rating?: EditRatingNumber | EditRating | null;
  format?: PostFormat;
  rendered?: boolean;
  lint?: { hard: string[]; soft: string[] };
  body?: string;
}

export async function listWeeks(): Promise<string[]> {
  let entries: import("node:fs").Dirent[];
  try {
    entries = await fs.readdir(resolveContentPath("weeks"), { withFileTypes: true });
  } catch (err) {
    if (isEnoent(err)) return [];
    throw err;
  }
  const weeks: string[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    try {
      weeks.push(assertWeek(entry.name));
    } catch {
    }
  }
  return weeks.sort((a, b) => b.localeCompare(a));
}

async function ignoreMissing<T>(read: Promise<T>): Promise<T | null> {
  try {
    return await read;
  } catch (err) {
    if (isEnoent(err) || err instanceof NotFoundError) return null;
    throw err;
  }
}

export async function assertPlanReadable(week: string): Promise<void> {
  await ignoreMissing(readBrief(week));
  await ignoreMissing(readPillar(week));
}

export async function readBrief(week: string): Promise<WeekBriefDoc> {
  const rel = briefPath(week);
  return readMarkdown(rel)
    .then((doc) => ({ path: rel, data: parseFrontmatter(BriefFrontmatterSchema, doc.data, rel), body: doc.body }))
    .catch(throwUnreadable(rel));
}

export async function saveBrief(week: string, brief: WeekBriefInput | string): Promise<string> {
  const w = assertWeek(week);
  const rel = briefPath(w);
  const obj: WeekBriefInput =
    typeof brief === "string" ? { goal: brief.trim() } : { ...brief, goal: brief.goal.trim() };
  if (!obj.goal) {
    throw new Error("Brief goal must be a non-empty string.");
  }
  const format = obj.format ?? "text";
  if (format !== "text" && format !== "carousel") {
    throw new Error("format must be text or carousel.");
  }
  await ignoreMissing(readBrief(w));
  const now = new Date().toISOString();
  const next = formatMarkdown({ data: briefFrontmatter(w, obj, format, now), body: formatBriefBody(obj) });
  const abs = resolveContentPath(rel);
  const withoutUpdated = (raw: string) => raw.replace(/^updated: .*$/m, "");
  await withFileLock(abs, async () => {
    const existingRaw = await fs.readFile(abs, "utf8").catch((err) => {
      if (isEnoent(err)) return null;
      throw err;
    });
    if (existingRaw !== null && withoutUpdated(existingRaw) !== withoutUpdated(next)) {
      await writeBackup((stamp) => briefBackupPath(w, stamp), existingRaw, now);
    }
    await writeFileAtomic(abs, next);
  });
  return rel;
}

export async function readPillar(week: string): Promise<WeekPillarDoc> {
  const rel = pillarPath(week);
  return readMarkdown(rel)
    .then((doc) => ({ path: rel, data: parseFrontmatter(PillarFrontmatterSchema, doc.data, rel), body: doc.body }))
    .catch((err) => {
      if (isEnoent(err)) {
        throw new NotFoundError("Pillar draft not found for this week. Generate the pillar first.");
      }
      throw toUnreadable(rel, err);
    });
}

export async function updatePillarBody(week: string, body: string): Promise<string> {
  const w = assertWeek(week);
  const rel = pillarPath(w);
  const abs = resolveContentPath(rel);
  if (typeof body !== "string" || body.trim() === "") {
    throw new Error("Pillar body must be a non-empty string.");
  }
  await withFileLock(abs, async () => {
    let data: Record<string, unknown> = {};
    try {
      const raw = await fs.readFile(abs, "utf8");
      const parsed = matter(raw, {});
      data = parseFrontmatter(PillarFrontmatterSchema, parsed.data, rel);
    } catch (err) {
      if (!isEnoent(err)) throw toUnreadable(rel, err);
    }
    const text = (key: string) => (typeof data[key] === "string" ? (data[key] as string) : undefined);
    const nextData = pillarFrontmatter(
      w,
      {
        topic: text("topic"),
        angle: text("angle"),
        model: text("model") ?? "manual",
        created: data.created instanceof Date ? data.created.toISOString() : text("created"),
        body,
      },
      new Date().toISOString(),
    );
    await writeFileAtomic(abs, formatMarkdown({ data: nextData, body: formatPillarBody(body) }));
  });
  return rel;
}

async function writeBackup(pathFor: (stamp: string) => string, raw: string, now: string): Promise<string> {
  for (let i = 1; ; i++) {
    const stamp = i === 1 ? now : `${now}-${i}`;
    const rel = pathFor(stamp);
    const abs = resolveContentPath(rel);
    if (!(await pathExists(abs))) {
      await writeFileAtomic(abs, raw);
      return rel;
    }
  }
}

export async function savePillar(
  week: string,
  pillar: WeekPillarInput | string,
  opts?: { confirmReplace?: boolean },
): Promise<string> {
  const w = assertWeek(week);
  const rel = pillarPath(w);
  const abs = resolveContentPath(rel);
  const input: WeekPillarInput = typeof pillar === "string" ? { body: pillar } : pillar;
  if (typeof input.body !== "string" || input.body.trim() === "") {
    throw new Error("Pillar body must be a non-empty string.");
  }
  const now = new Date().toISOString();
  const data = pillarFrontmatter(w, input, now);
  await withFileLock(abs, async () => {
    let existingRaw: string | null = null;
    try {
      existingRaw = await fs.readFile(abs, "utf8");
    } catch (err) {
      if (!isEnoent(err)) throw err;
    }
    if (existingRaw !== null) {
      if (!opts?.confirmReplace) {
        throw new ConflictError(`Pillar already exists for ${w}. Confirm replace to overwrite it.`);
      }
      await readPillar(w);
      await writeBackup((stamp) => pillarBackupPath(w, stamp), existingRaw, now);
    }
    await writeFileAtomic(abs, formatMarkdown({ data, body: formatPillarBody(input.body) }));
  });
  return rel;
}

export async function readWeekPost(
  week: string,
  date: string,
  platform: string,
): Promise<PostDoc> {
  const rel = weekPostPath(week, date, platform);
  return readMarkdown(rel)
    .then((doc) => ({ path: rel, data: parsePostFrontmatter(doc.data, rel), body: doc.body }))
    .catch(throwUnreadable(rel));
}

function buildWeekPostDoc(input: WeekPostInput): {
  w: string;
  d: string;
  p: string;
  rel: string;
  doc: MarkdownDoc;
} {
  const w = assertWeek(input.week);
  const d = assertDate(input.date);
  const p = assertPlatform(input.platform);
  if (!(POST_LENGTHS as readonly string[]).includes(input.length)) {
    throw new Error("Length must be short, medium or long.");
  }
  const status = input.status ?? "draft";
  if (!(POST_STATUSES as readonly string[]).includes(status)) {
    throw new Error(`Status must be one of: ${POST_STATUSES.join(", ")}.`);
  }
  const format = input.format ?? "text";
  if (format !== "text" && format !== "carousel") {
    throw new Error("format must be text or carousel.");
  }
  const rel = weekPostPath(w, d, p);
  const doc: MarkdownDoc = {
    data: {
      id: `${d}-${p}`,
      week: w,
      platform: p,
      status,
      topic: input.topic,
      angle: input.angle,
      format,
      model: input.model,
      created: input.created ?? new Date().toISOString(),
      edit_rating: normalizeEditRating(input.editRating),
      review_required: input.reviewRequired ?? false,
      lint: input.lint ?? { hard: [], soft: [] },
      variant_index: 1,
      selected: true,
      length: input.length,
      humanised: input.humanised,
      rendered: input.rendered ?? false,
    },
    body: `\n${input.body}\n`,
  };
  return { w, d, p, rel, doc };
}

async function writeWeekRaw(w: string, d: string, p: string, input: WeekPostInput): Promise<void> {
  if (input.humanised && typeof input.rawBody === "string") {
    await writeMarkdown(weekRawPath(w, d, p), {
      data: { id: `${d}-${p}-raw`, week: w, platform: p, humanised: false },
      body: `\n${input.rawBody}\n`,
    });
  } else if (!input.humanised) {
    await fs.rm(resolveContentPath(weekRawPath(w, d, p)), { force: true });
  }
}

export async function saveWeekPost(input: WeekPostInput): Promise<string> {
  const { w, d, p, rel, doc } = buildWeekPostDoc(input);
  await writeMarkdown(rel, doc);
  await writeWeekRaw(w, d, p, input);
  return rel;
}

export async function saveWeekPostUnless(
  input: WeekPostInput,
  protectedStatuses: ReadonlySet<string>,
  before: PostDoc | null,
): Promise<{ path: string; skippedStatus: string | null; existingData: Record<string, unknown> }> {
  const { w, d, p, rel, doc } = buildWeekPostDoc(input);
  const abs = resolveContentPath(rel);
  const result = await withFileLock(abs, async () => {
    try {
      const raw = await fs.readFile(abs, "utf8");
      const parsed = matter(raw, {});
      const status = typeof parsed.data.status === "string" ? parsed.data.status : null;
      if (status && protectedStatuses.has(status)) {
        return { path: rel, skippedStatus: status, existingData: parsed.data };
      }
      parsePostFrontmatter(parsed.data, rel);
      if (parsed.data.edit_rating_cleared === true) doc.data.edit_rating_cleared = true;
      const sameRating = normalizeEditRating(parsed.data.edit_rating) === normalizeEditRating(before?.data.edit_rating);
      if (parsed.content !== before?.body || !sameRating) {
        return { path: rel, skippedStatus: "changed", existingData: parsed.data };
      }
      if (parsed.data.review_required !== before.data.review_required) {
        doc.data.review_required = parsed.data.review_required;
      }
    } catch (err) {
      if (!isEnoent(err)) throw toUnreadable(rel, err);
    }
    await writeFileAtomic(abs, formatMarkdown(doc));
    return { path: rel, skippedStatus: null, existingData: doc.data };
  });
  if (result.skippedStatus === null) {
    await writeWeekRaw(w, d, p, input);
  }
  return result;
}

export function updatePostFile(
  rel: string,
  updater: (doc: MarkdownDoc) => MarkdownDoc | null,
): Promise<MarkdownDoc> {
  return updateMarkdown(rel, (doc) => {
    try {
      parsePostFrontmatter(doc.data, rel);
    } catch (err) {
      throw toUnreadable(rel, err);
    }
    return updater(doc);
  }).catch((err) => {
    throw isYamlError(err) ? toUnreadable(rel, err) : err;
  });
}

export async function updateWeekPost(
  week: string,
  date: string,
  platform: string,
  patch: WeekPostPatch,
): Promise<{ path: string } & MarkdownDoc> {
  const rel = weekPostPath(week, date, platform);
  const updated = await updatePostFile(rel, (doc) => {
    if (patch.status !== undefined) {
      if (!(POST_STATUSES as readonly string[]).includes(patch.status)) {
        throw new Error(`Status must be one of: ${POST_STATUSES.join(", ")}.`);
      }
      doc.data.status = patch.status;
    }
    if (patch.review_required !== undefined) {
      if (typeof patch.review_required !== "boolean") {
        throw new Error("review_required must be a boolean.");
      }
      doc.data.review_required = patch.review_required;
    }
    if (patch.health_claim_override !== undefined) {
      if (typeof patch.health_claim_override !== "boolean") {
        throw new Error("health_claim_override must be a boolean.");
      }
      doc.data.health_claim_override = patch.health_claim_override;
    }
    if (patch.edit_rating !== undefined) {
      if (patch.edit_rating === null) {
        setEditRating(doc.data, null);
      } else {
        const converted = convertLegacyEditRating(patch.edit_rating);
        if (typeof converted !== "number" || !Number.isInteger(converted) || converted < 1 || converted > 5) {
          throw new Error("edit_rating must be an integer from 1 to 5, or null.");
        }
        setEditRating(doc.data, converted);
      }
    }
    if (patch.format !== undefined) {
      if (patch.format !== "text" && patch.format !== "carousel") {
        throw new Error("format must be text or carousel.");
      }
      doc.data.format = patch.format;
    }
    if (patch.rendered !== undefined) {
      if (typeof patch.rendered !== "boolean") {
        throw new Error("rendered must be a boolean.");
      }
      doc.data.rendered = patch.rendered;
    }
    if (patch.lint !== undefined) {
      doc.data.lint = patch.lint;
    }
    if (patch.body !== undefined) {
      if (patch.health_claim_override === undefined && patch.body.trim() !== doc.body.trim()) delete doc.data.health_claim_override;
      doc.body = `\n${patch.body}\n`;
    }
    return doc;
  }).catch((err) => {
    if (isEnoent(err)) throw new NotFoundError("Post not found.");
    throw err;
  });

  return { path: rel, ...updated };
}

export async function saveWeekDeck(
  week: string,
  date: string,
  channel: string,
  deck: Deck,
  opts?: { overwrite?: boolean; postBody?: string },
): Promise<string> {
  const rel = weekDeckPath(week, date, channel);
  const abs = resolveContentPath(rel);
  const stored = opts?.postBody === undefined ? deck : { ...deck, post_hash: postTextHash(opts.postBody) };
  await withFileLock(abs, async () => {
    if (!opts?.overwrite && (await pathExists(abs))) {
      throw new Error(`Target already exists, stopping without writing: content/${rel}`);
    }
    await writeFileAtomic(abs, `${JSON.stringify(stored, null, 2)}\n`);
  });
  return rel;
}

export async function readWeekDeck(
  week: string,
  date: string,
  channel: string,
): Promise<unknown | null> {
  try {
    const text = await fs.readFile(resolveContentPath(weekDeckPath(week, date, channel)), "utf8");
    return JSON.parse(text) as unknown;
  } catch (err) {
    if (isEnoent(err)) return null;
    throw err;
  }
}


export async function weekExists(week: string): Promise<boolean> {
  try {
    return (await fs.stat(resolveContentPath(weekDir(week)))).isDirectory();
  } catch (err) {
    if (isEnoent(err)) return false;
    throw err;
  }
}

export async function listWeekDays(week: string): Promise<string[]> {
  const rel = `${weekDir(week)}/days`;
  let entries: import("node:fs").Dirent[];
  try {
    entries = await fs.readdir(resolveContentPath(rel), { withFileTypes: true });
  } catch (err) {
    if (isEnoent(err)) return [];
    throw err;
  }
  const dates: string[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    try {
      dates.push(assertDate(entry.name));
    } catch {
    }
  }
  return dates.sort();
}

export async function readWeekState(week: string): Promise<WeekState> {
  const w = assertWeek(week);
  const unreadable: UnreadableFile[] = [];
  const load = async <T>(rel: string, read: Promise<T>): Promise<T | null> => {
    try {
      return await ignoreMissing(read);
    } catch (err) {
      unreadable.push(toUnreadable(rel, err).file);
      return null;
    }
  };

  const brief = await load(briefPath(w), readBrief(w));
  const pillar = await load(pillarPath(w), readPillar(w));

  const days: WeekDayState[] = [];
  for (const date of await listWeekDays(w)) {
    const posts: WeekDayPostEntry[] = [];
    for (const platform of PLATFORMS) {
      const doc = await load(weekPostPath(w, date, platform), readWeekPost(w, date, platform));
      if (doc) posts.push({ platform, path: doc.path, data: doc.data, body: doc.body });
    }
    const decks: WeekDayDeckEntry[] = [];
    for (const channel of PLATFORMS) {
      const rel = weekDeckPath(w, date, channel);
      const deck = await load(rel, readWeekDeck(w, date, channel));
      if (deck !== null) decks.push({ channel, path: rel, deck });
    }
    days.push({ date, posts, decks });
  }

  return { week: w, brief, pillar, days, unreadable };
}
