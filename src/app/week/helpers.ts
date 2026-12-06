import { todayLocal } from "../../lib/client/api";
import type { BodyOf } from "../../lib/schemas/api";
import { assertWeek, getWeekDates as calendarWeekDates, isoWeekMonday } from "../../lib/schemas/calendar";
import { PLATFORMS, type Channel, type EditRating, type PostFormat } from "../../lib/schemas/enums";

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

export function formatDayHeading(dateStr: string): string {
  const parts = dateStr.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const weekday = d.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
  const monthDay = d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return `${weekday}, ${monthDay}`;
}

export function ratingToEditRating(rating: number): EditRating {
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
