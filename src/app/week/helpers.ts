import { todayLocal } from "../../lib/client/api";
import { parseIssues, type PerfEntry } from "../../lib/client/parsers";
import { lintPost } from "../../lib/linter";
import type { BodyOf } from "../../lib/schemas/api";
import { assertWeek, getWeekDates as calendarWeekDates, isoWeekMonday } from "../../lib/schemas/calendar";
import { normalizeEditRating, PLATFORMS, type Channel, type EditRatingNumber, type PostFormat, type PostStatus } from "../../lib/schemas/enums";
import type { WeekDayPostEntry } from "../../lib/schemas/week";

const WEEK_RE = /^(\d{4})-W(\d{2})$/;

export function getCurrentIsoWeek(now: Date = new Date()): string {
  const utc = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNum = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNum).padStart(2, "0")}`;
}

export function isValidIsoWeek(value: string): boolean {
  try {
    assertWeek(value);
    return true;
  } catch {
    return false;
  }
}

export function shiftIsoWeek(week: string, deltaWeeks: number): string {
  if (!isValidIsoWeek(week)) return getCurrentIsoWeek();
  const [, yStr, wStr] = WEEK_RE.exec(week)!;
  const monday = isoWeekMonday(Number(yStr), Number(wStr));
  const target = new Date(monday.getTime() + deltaWeeks * 7 * 86_400_000);
  const thursday = new Date(target.getTime() + 3 * 86_400_000);
  const yearStart = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 1));
  const weekNum = Math.ceil(((thursday.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${thursday.getUTCFullYear()}-W${String(weekNum).padStart(2, "0")}`;
}

export function getWeekDates(week: string): string[] {
  return isValidIsoWeek(week) ? calendarWeekDates(week) : [];
}

function utcDate(dateStr: string): Date | null {
  const parts = dateStr.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
}

export interface DayLabels {
  short: string;
  long: string;
  day: string;
  month: string;
  monthDay: string;
}

export function dayLabels(dateStr: string): DayLabels {
  const d = utcDate(dateStr);
  if (!d) return { short: dateStr, long: dateStr, day: "", month: "", monthDay: "" };
  const part = (opts: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-US", { ...opts, timeZone: "UTC" });
  return {
    short: part({ weekday: "short" }),
    long: part({ weekday: "long" }),
    day: part({ day: "numeric" }),
    month: part({ month: "short" }),
    monthDay: part({ month: "short", day: "numeric" }),
  };
}

export function formatWeekRange(week: string): string {
  const dates = getWeekDates(week);
  if (dates.length !== 7) return "";
  return `${dayLabels(dates[0]).monthDay} to ${dayLabels(dates[6]).monthDay}, ${dates[6].slice(0, 4)}`;
}

export function defaultDay(dates: readonly string[], today: string, datesWithPosts: readonly string[]): string {
  if (dates.includes(today)) return today;
  return dates.find((d) => datesWithPosts.includes(d)) ?? dates[0] ?? "";
}

export function readStatus(data: { status?: unknown }): PostStatus {
  const s = data.status;
  return s === "reviewed" || s === "rendered" || s === "exported" ? s : "draft";
}

export function firstLine(body: string): string {
  for (const line of body.split("\n")) {
    const text = line.trim();
    if (text) return text;
  }
  return "";
}

export type CellState = "empty" | "blocked" | "needs-review" | PostStatus;

export function hardIssues(post: WeekDayPostEntry) {
  const lint = post.data.lint && typeof post.data.lint === "object" ? post.data.lint : undefined;
  const stored = parseIssues(lint?.hard);
  if (stored.some(isHealthClaimLintIssue)) return stored;
  const live = lintPost({ platform: post.platform, body: post.body.trim(), softWarnings: false }).hard;
  return [...stored, ...live.filter(isHealthClaimLintIssue)];
}

export function isHealthClaimLintIssue(issue: { id?: string }): boolean {
  return issue.id === "H4";
}

export function blockingIssues(post: WeekDayPostEntry) {
  const hard = hardIssues(post);
  if (post.data.health_claim_override === true) {
    return hard.filter((issue) => !isHealthClaimLintIssue(issue));
  }
  return hard;
}

export function softIssues(post: WeekDayPostEntry) {
  const lint = post.data.lint && typeof post.data.lint === "object" ? post.data.lint : undefined;
  return parseIssues(lint?.soft);
}

export function cellState(post: WeekDayPostEntry | null): CellState {
  if (!post) return "empty";
  if (blockingIssues(post).length > 0) return "blocked";
  const status = readStatus(post.data);
  return status === "draft" && post.data.review_required === true ? "needs-review" : status;
}

export interface PostCounts {
  total: number;
  reviewed: number;
  exported: number;
  blocked: number;
}

export function countPosts(posts: readonly (WeekDayPostEntry | null)[]): PostCounts {
  const counts: PostCounts = { total: 0, reviewed: 0, exported: 0, blocked: 0 };
  for (const post of posts) {
    if (!post) continue;
    const status = readStatus(post.data);
    counts.total += 1;
    if (status !== "draft") counts.reviewed += 1;
    if (status === "exported") counts.exported += 1;
    if (blockingIssues(post).length > 0) counts.blocked += 1;
  }
  return counts;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

export type ReachKey = "reach" | "followers";
export type ReachDraft = Partial<Record<ReachKey, string>>;

export function loggedValue(entry: PerfEntry | undefined, key: ReachKey): string {
  const n = entry?.[key];
  return typeof n === "number" && Number.isFinite(n) ? String(n) : "";
}

export function reachValue(draft: ReachDraft | undefined, entry: PerfEntry | undefined, key: ReachKey): string {
  return draft?.[key] ?? loggedValue(entry, key);
}

export function isReachDirty(draft: ReachDraft | undefined, entry: PerfEntry | undefined): boolean {
  if (!draft) return false;
  return (["reach", "followers"] as const).some((key) => draft[key] !== undefined && draft[key]!.trim() !== loggedValue(entry, key));
}

export function groupByDate<T extends { date: string }>(rows: readonly T[]): { date: string; rows: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const list = groups.get(row.date);
    if (list) list.push(row);
    else groups.set(row.date, [row]);
  }
  return [...groups].map(([date, list]) => ({ date, rows: list }));
}

export function ratingToEditRating(rating: number): EditRatingNumber {
  if (Number.isInteger(rating) && rating >= 1 && rating <= 5) return rating as EditRatingNumber;
  return Math.min(5, Math.max(1, Math.round(rating))) as EditRatingNumber;
}

export function editRatingToNumber(value: unknown): number | "" {
  return normalizeEditRating(value) ?? "";
}

export interface BuildPerfPayloadInput {
  postId?: string;
  date: string;
  platform: Channel;
  topic?: string;
  format?: PostFormat;
  reach?: string;
  followers?: string;
}

function parseOptionalMetric(raw: string | undefined): number | null | undefined {
  if (raw === undefined) return undefined;
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const n = Number(trimmed);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

export function buildPerfPostPayload(input: BuildPerfPayloadInput): BodyOf<"POST /api/perf"> {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(input.date)
    ? input.date
    : todayLocal();
  const platform: Channel = PLATFORMS.includes(input.platform) ? input.platform : "linkedin";
  const post_id = input.postId && input.postId.trim() !== "" ? input.postId.trim() : `${date}-${platform}`;

  const payload: BodyOf<"POST /api/perf"> = {
    post_id,
    date,
    platform,
    ...(input.topic && input.topic.trim() !== "" ? { topic: input.topic.trim() } : {}),
    ...(input.format === "text" || input.format === "carousel" ? { format: input.format } : {}),
  };

  const reach = parseOptionalMetric(input.reach);
  if (reach !== undefined) payload.reach = reach;
  const followers = parseOptionalMetric(input.followers);
  if (followers !== undefined) payload.followers = followers;

  return payload;
}

export interface BriefForm {
  goal: string;
  audience: string;
  topic: string;
  angle: string;
  keyPoints: string;
  cta: string;
  link: string;
  format: PostFormat;
  reviewRequired: boolean;
}

const str = (data: Record<string, unknown>, key: string) => (typeof data[key] === "string" ? (data[key] as string) : "");

export function briefFromData(data: Record<string, unknown> | undefined): BriefForm {
  const d = data ?? {};
  const kp = d.key_points;
  return {
    goal: str(d, "goal"),
    audience: str(d, "audience"),
    topic: str(d, "topic"),
    angle: str(d, "angle"),
    keyPoints: Array.isArray(kp) ? kp.filter((v): v is string => typeof v === "string").join("\n") : str(d, "key_points"),
    cta: str(d, "cta"),
    link: str(d, "link"),
    format: d.format === "carousel" ? "carousel" : "text",
    reviewRequired: d.review_required === true,
  };
}

export function isStaleWeekReply(targetWeek: string, currentWeek: string, token: number, latestToken: number): boolean {
  return token !== latestToken || currentWeek !== targetWeek;
}

export function buildBriefPayload(b: BriefForm): Record<string, unknown> {
  const opt = (key: string, v: string) => (v.trim() ? { [key]: v.trim() } : {});
  const keyPoints = b.keyPoints.split("\n").map((l) => l.trim()).filter(Boolean);
  return {
    goal: b.goal.trim(),
    ...opt("audience", b.audience),
    ...opt("topic", b.topic),
    ...opt("angle", b.angle),
    ...(b.keyPoints.trim() ? { key_points: keyPoints } : {}),
    ...opt("cta", b.cta),
    ...opt("link", b.link),
    format: b.format,
    review_required: b.reviewRequired,
  };
}

export type WeekPostSummary = {
  total?: number;
  succeeded?: number;
  failed?: number;
  skipped?: number;
  failures?: ReadonlyArray<{ date: string; platform: string; error: string }>;
  results?: ReadonlyArray<{ notes: readonly string[] }>;
};

export const CHANGED_NOTE = "skipped_changed";

export function weekGenerateMessage(action: "all" | "pillar" | "posts", posts?: WeekPostSummary): { error: boolean; message: string } {
  if (action === "pillar") return { error: false, message: "Pillar draft generated and saved to pillar.md." };
  const total = posts?.total ?? 21;
  const succeeded = posts?.succeeded ?? 0;
  const failed = posts?.failed ?? 0;
  const skipped = posts?.skipped ?? 0;
  const changed = (posts?.results ?? []).filter((r) => r.notes.includes(CHANGED_NOTE)).length;
  const locked = skipped - changed;
  const kept = [
    locked > 0 ? ` Kept ${locked} reviewed or exported post(s) unchanged.` : "",
    changed > 0 ? ` Kept ${changed} post(s) that changed while the new posts were being written.` : "",
  ].join("");
  if (failed > 0) {
    const list = (posts?.failures ?? []).slice(0, 5).map((f) => `${f.date} ${f.platform}`).join(", ");
    const extra = (posts?.failures?.length ?? 0) - 5;
    const more = extra > 0 ? ` and ${extra} more` : "";
    const detail = list ? `: ${list}${more}.` : ".";
    if (succeeded === 0 && skipped === 0) {
      return { error: true, message: `No posts were generated. Failed ${failed} of ${total}${detail}` };
    }
    return { error: true, message: `Generated ${succeeded} of ${total} posts. ${failed} failed${detail}${kept}` };
  }
  const base =
    action === "all"
      ? `Pillar draft and ${succeeded} posts generated.`
      : `${succeeded} posts generated from pillar.md.`;
  return { error: false, message: `${base}${kept}` };
}
