import { promises as fs } from "node:fs";
import path from "node:path";
import type { Deck } from "../deck";
import {
  PLATFORMS,
  assertDate,
  assertPlatform,
  type Platform,
} from "./daily";
import { NotFoundError } from "../http/errors";
import { readMarkdown, writeMarkdown, type MarkdownDoc } from "./markdown";
import { resolveContentPath } from "./paths";
import type { PostLength } from "./posts";

export const POST_STATUSES = ["draft", "reviewed", "rendered", "exported"] as const;
export type PostStatus = (typeof POST_STATUSES)[number];

export const EDIT_RATINGS = ["as-is", "light", "rewrite"] as const;
export type EditRating = (typeof EDIT_RATINGS)[number];

const WEEK_RE = /^(\d{4})-W(\d{2})$/;
const LENGTHS: readonly string[] = ["short", "medium", "long"];

export interface WeekBriefInput {
  goal: string;
  audience?: string;
  key_points?: string[] | string;
  cta?: string;
  link?: string;
  topic?: string;
  angle?: string;
  format?: "text" | "carousel";
  review_required?: boolean;
}

export interface WeekPillarInput {
  topic?: string;
  angle?: string;
  model?: string;
  created?: string;
  body: string;
}

export interface WeekPostInput {
  week: string;
  date: string;
  platform: string;
  topic: string;
  angle: string;
  format?: "text" | "carousel";
  model: string;
  body: string;
  length: PostLength;
  humanised: boolean;
  reviewRequired?: boolean;
  status?: PostStatus;
  editRating?: EditRating | null;
  rendered?: boolean;
  created?: string;
  rawBody?: string;
  lint?: { hard: string[]; soft: string[] };
}

export interface WeekPostPatch {
  status?: PostStatus;
  review_required?: boolean;
  edit_rating?: EditRating | null;
  format?: "text" | "carousel";
  rendered?: boolean;
  lint?: { hard: string[]; soft: string[] };
  body?: string;
}

interface WeekDayPostEntry {
  platform: Platform;
  path: string;
  data: Record<string, unknown>;
  body: string;
}

interface WeekDayDeckEntry {
  channel: Platform;
  path: string;
  deck: unknown;
}

export interface WeekDayState {
  date: string;
  posts: WeekDayPostEntry[];
  decks: WeekDayDeckEntry[];
}

export interface WeekState {
  week: string;
  brief: ({ path: string } & MarkdownDoc) | null;
  pillar: ({ path: string } & MarkdownDoc) | null;
  days: WeekDayState[];
}

function isoWeekMonday(year: number, weekNum: number): Date {
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const dayOfWeek = jan4.getUTCDay() || 7;
  const week1Monday = new Date(Date.UTC(year, 0, 4 - (dayOfWeek - 1)));
  return new Date(week1Monday.getTime() + (weekNum - 1) * 7 * 86_400_000);
}

export function assertWeek(value: unknown): string {
  if (typeof value !== "string") {
    throw new Error("Week must be in YYYY-Www format (for example 2026-W48).");
  }
  const m = WEEK_RE.exec(value);
  if (!m) {
    throw new Error("Week must be in YYYY-Www format (for example 2026-W48).");
  }
  const year = Number(m[1]);
  const weekNum = Number(m[2]);
  if (weekNum < 1 || weekNum > 53) {
    throw new Error(`Invalid week number: ${value}`);
  }
  const monday = isoWeekMonday(year, weekNum);
  if (weekNum === 53) {
    const thursday = new Date(monday.getTime() + 3 * 86_400_000);
    if (thursday.getUTCFullYear() !== year) {
      throw new Error(`Year ${year} does not have a week 53.`);
    }
  }
  return value;
}

export function getWeekDates(week: string): string[] {
  assertWeek(week);
  const [, yStr, wStr] = WEEK_RE.exec(week)!;
  const monday = isoWeekMonday(Number(yStr), Number(wStr));
  const dates: string[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday.getTime() + i * 86_400_000);
    dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
}

export function assertDateInWeek(week: string, date: string): string {
  const w = assertWeek(week);
  const d = assertDate(date);
  if (!getWeekDates(w).includes(d)) {
    throw new Error(`Date ${d} does not belong to week ${w}.`);
  }
  return d;
}

function weekDir(week: string): string {
  return `weeks/${assertWeek(week)}`;
}

export function briefPath(week: string): string {
  return `${weekDir(week)}/brief.md`;
}

export function pillarPath(week: string): string {
  return `${weekDir(week)}/pillar.md`;
}

function weekDayDir(week: string, date: string): string {
  return `${weekDir(week)}/days/${assertDate(date)}`;
}

export function weekPostPath(week: string, date: string, platform: string): string {
  return `${weekDayDir(week, date)}/${assertPlatform(platform)}.md`;
}

function weekRawPath(week: string, date: string, platform: string): string {
  return `${weekDayDir(week, date)}/raw/${assertPlatform(platform)}.md`;
}

function weekDeckPath(week: string, date: string, channel: string): string {
  return `${weekDayDir(week, date)}/${assertPlatform(channel)}-deck.json`;
}

export async function listWeeks(): Promise<string[]> {
  let entries: import("node:fs").Dirent[];
  try {
    entries = await fs.readdir(resolveContentPath("weeks"), { withFileTypes: true });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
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

function formatBriefBody(b: WeekBriefInput): string {
  const lines: string[] = [`# Campaign Brief`, "", `**Goal:** ${b.goal}`];
  if (b.audience) lines.push(`**Audience:** ${b.audience}`);
  if (b.topic) lines.push(`**Topic:** ${b.topic}`);
  if (b.angle) lines.push(`**Angle:** ${b.angle}`);
  if (b.cta) lines.push(`**CTA:** ${b.cta}`);
  if (b.link) lines.push(`**Link:** ${b.link}`);
  if (b.key_points !== undefined) {
    const pts = Array.isArray(b.key_points)
      ? b.key_points
      : b.key_points
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean);
    if (pts.length > 0) {
      lines.push("", "## Key Points", ...pts.map((p) => `- ${p}`));
    }
  }
  return `\n${lines.join("\n")}\n`;
}

export async function readBrief(week: string): Promise<{ path: string } & MarkdownDoc> {
  const rel = briefPath(week);
  const doc = await readMarkdown(rel);
  return { path: rel, ...doc };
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
  const data: Record<string, unknown> = {
    week: w,
    goal: obj.goal,
    audience: obj.audience ?? null,
    key_points: obj.key_points ?? [],
    cta: obj.cta ?? null,
    link: obj.link ?? null,
    topic: obj.topic ?? obj.goal.slice(0, 80),
    angle: obj.angle ?? obj.goal,
    format,
    review_required: obj.review_required ?? false,
    updated: new Date().toISOString(),
  };
  await writeMarkdown(rel, { data, body: formatBriefBody(obj) });
  return rel;
}

export async function readPillar(week: string): Promise<{ path: string } & MarkdownDoc> {
  const rel = pillarPath(week);
  const doc = await readMarkdown(rel).catch((err) => {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      throw new NotFoundError("Pillar draft not found for this week. Generate the pillar first.");
    }
    throw err;
  });
  return { path: rel, ...doc };
}

export async function updatePillarBody(week: string, body: string): Promise<string> {
  let data: Record<string, unknown> = {};
  try {
    data = (await readPillar(week)).data;
  } catch (err) {
    if (!(err instanceof NotFoundError)) throw err;
  }
  const text = (key: string) => (typeof data[key] === "string" ? (data[key] as string) : undefined);
  return savePillar(week, {
    topic: text("topic"),
    angle: text("angle"),
    model: text("model") ?? "manual",
    created: text("created"),
    body,
  });
}

export async function savePillar(week: string, pillar: WeekPillarInput | string): Promise<string> {
  const w = assertWeek(week);
  const rel = pillarPath(w);
  const input: WeekPillarInput = typeof pillar === "string" ? { body: pillar } : pillar;
  if (typeof input.body !== "string" || input.body.trim() === "") {
    throw new Error("Pillar body must be a non-empty string.");
  }
  const data: Record<string, unknown> = {
    week: w,
    topic: input.topic ?? "",
    angle: input.angle ?? "",
    model: input.model ?? "manual",
    created: input.created ?? new Date().toISOString(),
    updated: new Date().toISOString(),
  };
  await writeMarkdown(rel, { data, body: `\n${input.body.trim()}\n` });
  return rel;
}

export async function readWeekPost(
  week: string,
  date: string,
  platform: string,
): Promise<{ path: string } & MarkdownDoc> {
  const rel = weekPostPath(week, date, platform);
  const doc = await readMarkdown(rel);
  return { path: rel, ...doc };
}

export async function saveWeekPost(input: WeekPostInput): Promise<string> {
  const w = assertWeek(input.week);
  const d = assertDate(input.date);
  const p = assertPlatform(input.platform);
  if (!LENGTHS.includes(input.length)) {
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
      edit_rating: input.editRating ?? null,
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
  await writeMarkdown(rel, doc);

  if (input.humanised && typeof input.rawBody === "string") {
    await writeMarkdown(weekRawPath(w, d, p), {
      data: { id: `${d}-${p}-raw`, week: w, platform: p, humanised: false },
      body: `\n${input.rawBody}\n`,
    });
  } else if (!input.humanised) {
    await fs.rm(resolveContentPath(weekRawPath(w, d, p)), { force: true });
  }

  return rel;
}

export async function updateWeekPost(
  week: string,
  date: string,
  platform: string,
  patch: WeekPostPatch,
): Promise<{ path: string } & MarkdownDoc> {
  const rel = weekPostPath(week, date, platform);
  const doc = await readMarkdown(rel).catch((err) => {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") throw new NotFoundError("Post not found.");
    throw err;
  });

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
  if (patch.edit_rating !== undefined) {
    if (
      patch.edit_rating !== null &&
      !(EDIT_RATINGS as readonly string[]).includes(patch.edit_rating)
    ) {
      throw new Error(`edit_rating must be one of: ${EDIT_RATINGS.join(", ")}, or null.`);
    }
    doc.data.edit_rating = patch.edit_rating;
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
    doc.body = `\n${patch.body}\n`;
  }

  await writeMarkdown(rel, doc);
  return { path: rel, ...doc };
}

export async function saveWeekDeck(
  week: string,
  date: string,
  channel: string,
  deck: Deck,
  opts?: { overwrite?: boolean },
): Promise<string> {
  const rel = weekDeckPath(week, date, channel);
  const abs = resolveContentPath(rel);
  await fs.mkdir(path.dirname(abs), { recursive: true });
  const flag = opts?.overwrite ? "w" : "wx";
  try {
    await fs.writeFile(abs, `${JSON.stringify(deck, null, 2)}\n`, { encoding: "utf8", flag });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "EEXIST") {
      throw new Error(`Target already exists, stopping without writing: content/${rel}`);
    }
    throw err;
  }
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
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw err;
  }
}

export async function listWeekDayPosts(week: string, date: string): Promise<string[]> {
  const dir = weekDayDir(week, date);
  let names: string[];
  try {
    names = await fs.readdir(resolveContentPath(dir));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }
  return PLATFORMS.filter((p) => names.includes(`${p}.md`)).map((p) => `${dir}/${p}.md`);
}

export async function listWeekDays(week: string): Promise<string[]> {
  const rel = `${weekDir(week)}/days`;
  let entries: import("node:fs").Dirent[];
  try {
    entries = await fs.readdir(resolveContentPath(rel), { withFileTypes: true });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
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
  let brief: WeekState["brief"] = null;
  try {
    brief = await readBrief(w);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }

  let pillar: WeekState["pillar"] = null;
  try {
    pillar = await readPillar(w);
  } catch (err) {
    if (!(err instanceof NotFoundError)) throw err;
  }

  const dayDates = await listWeekDays(w);
  const days: WeekDayState[] = [];
  for (const date of dayDates) {
    const posts: WeekDayPostEntry[] = [];
    for (const platform of PLATFORMS) {
      try {
        const doc = await readWeekPost(w, date, platform);
        posts.push({ platform, path: doc.path, data: doc.data, body: doc.body });
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
      }
    }
    const decks: WeekDayDeckEntry[] = [];
    for (const channel of PLATFORMS) {
      const deck = await readWeekDeck(w, date, channel);
      if (deck !== null) {
        decks.push({ channel, path: weekDeckPath(w, date, channel), deck });
      }
    }
    days.push({ date, posts, decks });
  }

  return { week: w, brief, pillar, days };
}
