import { todayLocal } from "../../lib/client/api";

export const CHANNELS = ["linkedin", "instagram", "facebook"] as const;
export type Channel = (typeof CHANNELS)[number];

export type PostStatus = "draft" | "reviewed" | "rendered" | "exported";
export type PostFormat = "text" | "carousel";
export type PostLength = "short" | "medium" | "long";
export type EditRatingString = "as-is" | "light" | "rewrite";

export interface WeekPostEntry {
  platform: Channel;
  path: string;
  data: Record<string, unknown>;
  body: string;
}

export interface WeekDayState {
  date: string;
  posts: WeekPostEntry[];
  decks: Array<{ channel: Channel; path: string; deck: unknown }>;
}

export interface WeekState {
  week: string;
  brief: { path: string; data: Record<string, unknown>; body: string } | null;
  pillar: { path: string; data: Record<string, unknown>; body: string } | null;
  days: WeekDayState[];
}

const WEEK_RE = /^(\d{4})-W(\d{2})$/;

function isoWeekMonday(year: number, weekNum: number): Date {
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const dayOfWeek = jan4.getUTCDay() || 7;
  const week1Monday = new Date(Date.UTC(year, 0, 4 - (dayOfWeek - 1)));
  return new Date(week1Monday.getTime() + (weekNum - 1) * 7 * 86_400_000);
}

export function getCurrentIsoWeek(now: Date = new Date()): string {
  const utc = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNum = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNum).padStart(2, "0")}`;
}

export function isValidIsoWeek(value: string): boolean {
  const m = WEEK_RE.exec(value);
  if (!m) return false;
  const year = Number(m[1]);
  const weekNum = Number(m[2]);
  if (weekNum < 1 || weekNum > 53) return false;
  if (weekNum === 53) {
    const monday = isoWeekMonday(year, weekNum);
    const thursday = new Date(monday.getTime() + 3 * 86_400_000);
    return thursday.getUTCFullYear() === year;
  }
  return true;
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
  if (!isValidIsoWeek(week)) return [];
  const [, yStr, wStr] = WEEK_RE.exec(week)!;
  const monday = isoWeekMonday(Number(yStr), Number(wStr));
  const dates: string[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday.getTime() + i * 86_400_000);
    dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
}

export function formatDayHeading(dateStr: string): string {
  const parts = dateStr.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const weekday = d.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
  const monthDay = d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return `${weekday}, ${monthDay}`;
}

export function ratingToEditRating(rating: number): EditRatingString {
  if (rating >= 4) return "as-is";
  if (rating === 3) return "light";
  return "rewrite";
}

export function editRatingToNumber(value: unknown): number | "" {
  if (typeof value === "number" && value >= 1 && value <= 5) return Math.round(value);
  if (value === "as-is") return 5;
  if (value === "light") return 3;
  if (value === "rewrite") return 1;
  return "";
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

export function buildPerfPostPayload(input: BuildPerfPayloadInput): Record<string, unknown> {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(input.date)
    ? input.date
    : todayLocal();
  const platform: Channel = CHANNELS.includes(input.platform) ? input.platform : "linkedin";
  const post_id = input.postId && input.postId.trim() !== "" ? input.postId.trim() : `${date}-${platform}`;

  const payload: Record<string, unknown> = {
    post_id,
    date,
    platform,
    ...(input.topic && input.topic.trim() !== "" ? { topic: input.topic.trim() } : {}),
    ...(input.format === "text" || input.format === "carousel" ? { format: input.format } : {}),
  };

  if (input.reach !== undefined && input.reach.trim() !== "") {
    const n = Number(input.reach);
    if (Number.isFinite(n) && n >= 0) payload.reach = n;
  }
  if (input.followers !== undefined && input.followers.trim() !== "") {
    const n = Number(input.followers);
    if (Number.isFinite(n) && n >= 0) payload.followers = n;
  }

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
