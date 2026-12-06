import { FEATURE_DEFAULTS } from "../features/defaults";
import type { LogEntry } from "../store/log";
import type { EditRating } from "../store/weeks";

export interface PerfConfig {
  min_posts?: number;
  min_group?: number;
}

export interface RankedGroup {
  topic: string;
  format: string;
  count: number;
  avgReach: number;
  avgEditRating: number;
  reason: string;
}

export interface RankResult {
  active: boolean;
  loggedCount: number;
  threshold: number;
  needed: number;
  ranked: RankedGroup[];
}

const EDIT_RATING_SCORE: Record<EditRating, number> = {
  "as-is": 3,
  light: 2,
  rewrite: 1,
};

function scoreEditRating(rating: EditRating | null | undefined): number {
  if (!rating) return 0;
  return EDIT_RATING_SCORE[rating] ?? 0;
}

function formatReach(avgReach: number): string {
  return Math.round(avgReach).toLocaleString("en-US");
}

function buildReason(topic: string, format: string, count: number, avgReach: number, avgEditRating: number): string {
  const reachStr = formatReach(avgReach);
  const ratingSuffix =
    avgEditRating > 0 ? ` (avg edit rating ${avgEditRating.toFixed(1)}/3)` : "";
  return `Your last ${count} ${topic} ${format} posts averaged ${reachStr} reach${ratingSuffix}.`;
}

function mostFrequent(counts: ReadonlyMap<string, number>): string {
  let best = "";
  let bestCount = 0;
  for (const [value, count] of counts) {
    if (count > bestCount || (count === bestCount && value < best)) {
      best = value;
      bestCount = count;
    }
  }
  return best;
}

export function rankAngles(entries: readonly LogEntry[], config?: PerfConfig): RankResult {
  const threshold = config?.min_posts ?? FEATURE_DEFAULTS.performance_loop.min_posts;
  const minGroup = config?.min_group ?? FEATURE_DEFAULTS.performance_loop.min_group;

  const logged = entries.filter(
    (e): e is LogEntry & { reach: number } =>
      typeof e.reach === "number" && Number.isFinite(e.reach),
  );

  const loggedCount = logged.length;
  if (loggedCount < threshold) {
    return {
      active: false,
      loggedCount,
      threshold,
      needed: threshold - loggedCount,
      ranked: [],
    };
  }

  const groups = new Map<
    string,
    { casings: Map<string, number>; format: string; items: Array<LogEntry & { reach: number }> }
  >();

  for (const entry of logged) {
    const topic = entry.topic.trim();
    const format = (entry.format || "text").trim().toLowerCase();
    if (!topic) continue;
    const key = `${topic.toLowerCase()}\0${format}`;
    let group = groups.get(key);
    if (!group) {
      group = { casings: new Map(), format, items: [] };
      groups.set(key, group);
    }
    group.casings.set(topic, (group.casings.get(topic) ?? 0) + 1);
    group.items.push(entry);
  }

  const ranked: RankedGroup[] = [];
  for (const group of groups.values()) {
    if (group.items.length < minGroup) continue;
    const topic = mostFrequent(group.casings);
    const count = group.items.length;
    const totalReach = group.items.map((item) => item.reach).sort((x, y) => x - y).reduce((sum, r) => sum + r, 0);
    const editScores = group.items.map((item) => scoreEditRating(item.edit_rating)).filter((s) => s > 0);
    const avgReach = totalReach / count;
    const avgEditRating =
      editScores.length === 0 ? 0 : editScores.reduce((sum, s) => sum + s, 0) / editScores.length;

    ranked.push({
      topic,
      format: group.format,
      count,
      avgReach,
      avgEditRating,
      reason: buildReason(topic, group.format, count, avgReach, avgEditRating),
    });
  }

  ranked.sort((a, b) => {
    if (b.avgReach !== a.avgReach) return b.avgReach - a.avgReach;
    if (b.avgEditRating !== a.avgEditRating) return b.avgEditRating - a.avgEditRating;
    const topicCmp = a.topic.localeCompare(b.topic);
    if (topicCmp !== 0) return topicCmp;
    const formatCmp = a.format.localeCompare(b.format);
    if (formatCmp !== 0) return formatCmp;
    const raw = (x: string, y: string) => (x < y ? -1 : x > y ? 1 : 0);
    return raw(a.topic, b.topic) || raw(a.format, b.format);
  });

  return {
    active: true,
    loggedCount,
    threshold,
    needed: 0,
    ranked,
  };
}
