import type { UnreadableFile } from "../schemas/post";

export type Issue = { id: string; message: string };
export type LintState = { hard: Issue[]; soft: Issue[]; passed: boolean };

export function parseIssues(items: unknown): Issue[] {
  if (!Array.isArray(items)) return [];
  const out: Issue[] = [];
  for (const item of items) {
    if (typeof item === "string") {
      const text = item.trim();
      if (!text) continue;
      const idx = text.indexOf(":");
      out.push(idx > 0 ? { id: text.slice(0, idx).trim(), message: text.slice(idx + 1).trim() } : { id: "", message: text });
    } else if (item && typeof item === "object") {
      const obj = item as { id?: unknown; message?: unknown };
      if (typeof obj.message === "string" && obj.message.trim() !== "") {
        out.push({ id: typeof obj.id === "string" ? obj.id : "", message: obj.message });
      }
    }
  }
  return out;
}

export function issueLabel(issue: Issue): string {
  return issue.id ? `${issue.id}: ${issue.message}` : issue.message;
}

export function parseLint(lint: unknown): LintState | null {
  if (!lint || typeof lint !== "object") return null;
  const obj = lint as { hard?: unknown; soft?: unknown; passed?: unknown };
  const hard = parseIssues(obj.hard);
  return { hard, soft: parseIssues(obj.soft), passed: typeof obj.passed === "boolean" ? obj.passed : hard.length === 0 };
}

export type RankedAngle = {
  topic: string;
  format: string;
  count: number;
  avgReach: number;
  avgEditRating?: number;
  reason: string;
};

export type PerfEntry = {
  date?: string;
  post_id?: string;
  platform?: string;
  topic?: string;
  format?: string;
  length?: string;
  edit_rating?: string | number | null;
  reach?: number;
  followers?: number;
};

export type PerfState = {
  active: boolean;
  enabled: boolean;
  loggedCount: number;
  threshold: number;
  entries: PerfEntry[];
  ranked: RankedAngle[];
  unreadable?: UnreadableFile[];
};

const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);

function parseRanked(item: unknown): RankedAngle | null {
  if (!item || typeof item !== "object") return null;
  const r = item as Record<string, unknown>;
  const topic = (typeof r.topic === "string" ? r.topic.trim() : "") || "General";
  const format = (typeof r.format === "string" ? r.format.trim() : "") || "text";
  const count = num(r.count, 0);
  const avgReach = num(r.avgReach, 0);
  const reason =
    typeof r.reason === "string" && r.reason.trim() !== ""
      ? r.reason.trim()
      : `${count} ${topic} ${format} posts averaged ${Math.round(avgReach).toLocaleString("en-US")} reach.`;
  return { topic, format, count, avgReach, ...(typeof r.avgEditRating === "number" ? { avgEditRating: r.avgEditRating } : {}), reason };
}

export function parsePerf(raw: unknown): PerfState | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.active !== "boolean" || typeof obj.loggedCount !== "number" || typeof obj.threshold !== "number") return null;
  const ranked = Array.isArray(obj.ranked) ? obj.ranked.map(parseRanked).filter((r): r is RankedAngle => r !== null) : [];
  return {
    active: obj.active,
    enabled: obj.enabled !== false,
    loggedCount: obj.loggedCount,
    threshold: obj.threshold,
    entries: Array.isArray(obj.entries) ? (obj.entries as PerfEntry[]) : [],
    ranked,
    ...(Array.isArray(obj.unreadable) ? { unreadable: obj.unreadable as UnreadableFile[] } : {}),
  };
}

export function activeRanking(perf: PerfState | null): PerfState | null {
  if (!perf || !perf.active || !perf.enabled) return null;
  if (perf.loggedCount < perf.threshold || perf.ranked.length === 0) return null;
  return perf;
}

export function reasonsOrError(data: unknown, fallback: string): string {
  const d = data && typeof data === "object" ? (data as Record<string, unknown>) : {};
  const reasons = Array.isArray(d.reasons) ? d.reasons.filter((r): r is string => typeof r === "string" && r.trim() !== "") : [];
  if (reasons.length > 0) return reasons.join(" ");
  return typeof d.error === "string" && d.error.trim() !== "" ? d.error : fallback;
}

export const PLATFORM_LABELS = { linkedin: "LinkedIn", instagram: "Instagram", facebook: "Facebook" } as const;

export function platformLabel(platform: string): string {
  return Object.hasOwn(PLATFORM_LABELS, platform) ? PLATFORM_LABELS[platform as keyof typeof PLATFORM_LABELS] : platform;
}
