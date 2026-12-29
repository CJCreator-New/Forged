import type { Route } from "@playwright/test";
import type { ApiTable } from "../helpers";

export const WEEK = "2026-W48";
export const PREV_WEEK = "2026-W47";
export const NEXT_WEEK = "2026-W49";
export const FIXED_NOW = new Date("2026-11-25T10:00:00");
export const DATES = ["2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29"];
export const CHANNELS = ["linkedin", "instagram", "facebook"] as const;
export type Channel = (typeof CHANNELS)[number];

export const BRIEF_DATA = {
  goal: "Help ops leaders find broken handoffs",
  audience: "Ops managers",
  topic: "AI Ops",
  angle: "Automation fails at handoffs",
  key_points: ["Most automation breaks at handoffs", "Measure exceptions first"],
  cta: "Where do your handoffs break?",
  link: "https://example.com/handoffs",
  format: "text",
  review_required: false,
};

export const PILLAR_BODY = "Most automation projects fail at the handoff between people and systems.";

export function postBody(date: string, channel: Channel, tag = "v1"): string {
  return `${channel} post for ${date} (${tag}). Handoffs are where automation quietly breaks.`;
}

export function post(date: string, channel: Channel, data: Record<string, unknown> = {}, tag = "v1") {
  return {
    platform: channel,
    path: `weeks/${WEEK}/days/${date}/${channel}.md`,
    data: {
      id: `${date}-${channel}`,
      week: WEEK,
      platform: channel,
      status: "draft",
      topic: "AI Ops",
      format: "text",
      length: "medium",
      review_required: false,
      lint: { hard: [], soft: [] },
      ...data,
    },
    body: postBody(date, channel, tag),
  };
}

export function perfEntry(date: string, channel: Channel, over: Record<string, unknown> = {}) {
  return {
    date,
    post_id: `${WEEK}-${date}-${channel}`,
    platform: channel,
    topic: "AI Ops",
    format: "text",
    length: "medium",
    variant: 1,
    minutes: null,
    edit_rating: null,
    reach: null,
    followers: null,
    ...over,
  };
}

export type WeekStateFixture = {
  week: string;
  brief: { path: string; data: Record<string, unknown>; body: string } | null;
  pillar: { path: string; data: Record<string, unknown>; body: string } | null;
  days: { date: string; posts: ReturnType<typeof post>[]; decks: unknown[] }[];
  unreadable?: { path: string; error: string }[];
};

export function emptyWeek(week = WEEK): WeekStateFixture {
  return { week, brief: null, pillar: null, days: [] };
}

export function withPillar(week = WEEK): WeekStateFixture {
  return {
    week,
    brief: { path: `weeks/${week}/brief.md`, data: BRIEF_DATA, body: "" },
    pillar: { path: `weeks/${week}/pillar.md`, data: { model: "openrouter:test/model:free" }, body: PILLAR_BODY },
    days: [],
  };
}

export function fullWeek(overrides: Record<string, Record<string, unknown>> = {}, tags: Record<string, string> = {}): WeekStateFixture {
  return {
    ...withPillar(),
    days: DATES.map((date) => ({
      date,
      posts: CHANNELS.map((ch) => post(date, ch, overrides[`${date}|${ch}`] ?? {}, tags[`${date}|${ch}`] ?? "v1")),
      decks: [],
    })),
  };
}

export function perfState(over: Partial<{ active: boolean; loggedCount: number; threshold: number; enabled: boolean; ranked: unknown[]; unreadable: unknown[] }> = {}) {
  return { active: false, loggedCount: 0, threshold: 20, needed: 20, entries: [], ranked: [], enabled: true, ...over };
}

export const RANKED = [
  { topic: "AI Ops", format: "carousel", count: 4, avgReach: 1200, avgEditRating: 2.5, reason: "Your last 4 AI Ops carousels averaged 1,200 reach." },
  { topic: "HR", format: "text", count: 3, avgReach: 640.4, reason: "Your last 3 HR text posts averaged 640 reach." },
];

export function weekGet(states: Record<string, WeekStateFixture | (() => WeekStateFixture)>, weeks: string[] = [WEEK, PREV_WEEK]) {
  return async (route: Route) => {
    const url = new URL(route.request().url());
    const w = url.searchParams.get("week");
    if (!w) return { weeks };
    const s = states[w];
    if (!s) return emptyWeek(w);
    return typeof s === "function" ? s() : s;
  };
}

export function baseTable(state: WeekStateFixture | (() => WeekStateFixture), perf = perfState()): ApiTable {
  return {
    "GET /api/voice": { exists: true },
    "GET /api/features": [{ key: "humanise", defaultValue: true, currentValue: true }],
    "GET /api/week": weekGet({ [WEEK]: state }),
    "GET /api/perf": perf,
  };
}
