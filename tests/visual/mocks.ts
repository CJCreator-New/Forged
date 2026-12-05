// Fixed API fixtures for the visual baseline. Deterministic: no dates from the clock, no random values.
import type { Route } from "@playwright/test";
import type { ApiTable } from "../e2e/helpers";

export const FIXED_NOW = new Date("2026-11-30T09:00:00+05:30"); // Monday of ISO week 2026-W49
export const WEEK = "2026-W49";
export const DATE = "2026-11-30";

const DEFAULTS: Record<string, unknown> = {
  trend_mode: false,
  humanise: true,
  carousel_render: false,
  icons: false,
  theme: "clean-light",
  styling: { corner: "rounded", card: "flat", padding: "medium" },
  logo: { enabled: false, corner: "top-right", size: "small", opacity: 1, all_slides: false },
  variants: 2,
  length: "medium",
  performance_loop: { enabled: true, min_posts: 20, min_group: 3 },
  linter_soft_warnings: true,
};

export function featureRows(overrides: Record<string, unknown> = {}) {
  return Object.entries(DEFAULTS).map(([key, defaultValue]) => ({
    key,
    defaultValue,
    currentValue: key in overrides ? overrides[key] : defaultValue,
  }));
}

const VOICE = `# Voice

## Tone
- Clear, direct, curious.

## Never use
- Emojis
- Em dashes
`;

export const voiceFilled = { exists: true, content: VOICE };
export const voiceEmpty = { exists: false, content: "" };

const ANGLES = [
  {
    title: "Ops teams are automating the wrong step",
    hooks: [
      "Most automation projects speed up the step that was never slow.",
      "The bottleneck is the handoff, not the task.",
      "Before you buy another tool, time the waiting.",
    ],
    format: "text",
    why_it_could_travel: "Names a common mistake that ops leaders recognise.",
  },
  {
    title: "Five handoffs that quietly cost a week",
    hooks: ["Every handoff is a queue.", "Count the queues, not the steps.", "A week hides in five small waits."],
    format: "carousel",
    why_it_could_travel: "A list format that works as slides.",
  },
  {
    title: "Why onboarding checklists fail in week two",
    hooks: ["Week one is a checklist. Week two is a person.", "The checklist ends before the confusion does.", "Ask what week two needs."],
    format: "text",
    why_it_could_travel: "Relatable for people leaders and new hires.",
  },
];

export const ideasOk = { angles: ANGLES, date: DATE, topic: "Ops automation", path: `ideas/${DATE}-ops-automation.md` };

const BODIES: Record<string, string> = {
  linkedin:
    "Most automation projects speed up the step that was never slow.\n\nThe real delay sits in the handoff between teams. A request waits two days for a reply that takes ten minutes to write.\n\nTime the waiting before you buy another tool.\n\nWhere does your team's work sit still the longest?",
  instagram:
    "Speed up the wait, not the work.\n\nMost delays live in handoffs.\nTime them first.\n\n#operations #automation #productivity",
  facebook:
    "We automated the fast part and left the slow part alone. The handoff between teams is where work waits. What is the longest wait in your process?",
};

function draftResult(platform: string) {
  const body = BODIES[platform];
  return {
    platform,
    path: `daily/${DATE}/${platform}.md`,
    body,
    passed: true,
    hard: [],
    soft: platform === "linkedin" ? [{ id: "S2", message: "Hook is longer than the visible limit." }] : [],
    variants: [
      { variant_index: 1, hook: body.split("\n")[0], body, lint: { hard: [], soft: [], passed: true } },
      {
        variant_index: 2,
        hook: "The bottleneck is the handoff, not the task.",
        body: `The bottleneck is the handoff, not the task.\n\n${body.split("\n").slice(1).join("\n")}`,
        lint: { hard: [], soft: [], passed: true },
      },
    ],
    humanised: true,
    notes: [],
    length: "medium",
    review_required: false,
    status: "draft",
    edit_rating: null,
    selected_variant_index: 1,
  };
}

export const draftsOk = { draftResults: ["linkedin", "instagram", "facebook"].map(draftResult) };

const SLIDES = [
  { type: "cover", title: "Five handoffs that cost a week", body: "Where work waits" },
  { type: "point", title: "Request intake", body: "Two days in a shared inbox" },
  { type: "point", title: "Approval", body: "Waiting on one person" },
  { type: "stat", title: "62%", body: "of cycle time is waiting" },
  { type: "point", title: "Handover to delivery", body: "Context lost in a ticket" },
  { type: "quote", title: "Count the queues, not the steps.", body: "" },
  { type: "cta", title: "Which handoff costs you most?", body: "" },
];

export const deckOk = {
  deck: {
    deck_id: `${DATE}-handoffs-01`,
    channel: "instagram",
    size: { w: 1080, h: 1350 },
    theme: "clean-light",
    slides: SLIDES,
  },
  path: `daily/${DATE}/decks/instagram-deck.json`,
};

function weekDates(): string[] {
  return ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"];
}

export const weekState = {
  week: WEEK,
  brief: {
    path: `weeks/${WEEK}/brief.md`,
    data: {
      goal: "Show that handoffs, not tasks, slow ops teams down",
      audience: "Ops and people leaders",
      topic: "Operations",
      angle: "Ops teams are automating the wrong step",
      key_points: ["Handoffs hide most of the waiting", "Time the waits first", "Fix one queue per week"],
      cta: "Ask readers where work waits longest",
    },
    body: "",
  },
  pillar: {
    path: `weeks/${WEEK}/pillar.md`,
    data: {},
    body: "Most automation projects speed up the step that was never slow. The real delay sits in the handoffs between teams.",
  },
  days: weekDates().map((date, i) => ({
    date,
    posts: ["linkedin", "instagram", "facebook"].map((platform) => ({
      platform,
      path: `weeks/${WEEK}/days/${date}/${platform}.md`,
      data: {
        status: (["draft", "reviewed", "rendered", "exported"] as const)[(i + platform.length) % 4],
        format: i % 3 === 1 ? "carousel" : "text",
        length: "medium",
        review_required: false,
        edit_rating: null,
        lint: { hard: [], soft: [] },
      },
      body: `Day ${i + 1}. ${BODIES[platform].split("\n")[0]}`,
    })),
    decks: [],
  })),
};

export const perfActive = {
  enabled: true,
  active: true,
  loggedCount: 24,
  threshold: 20,
  entries: [
    { date: "2026-11-24", post_id: "2026-11-24-linkedin", platform: "linkedin", topic: "AI", format: "carousel", length: "medium", edit_rating: "light", reach: 1200, followers: 340 },
    { date: "2026-11-25", post_id: "2026-11-25-instagram", platform: "instagram", topic: "Operations", format: "text", length: "short", edit_rating: "as-is", reach: 800, followers: 341 },
  ],
  ranked: [
    { topic: "AI", format: "carousel", count: 4, avgReach: 1200, avgEditRating: 2.5, reason: "Your last 4 AI carousels averaged 1,200 reach." },
    { topic: "Operations", format: "text", count: 3, avgReach: 640, reason: "Your last 3 Operations text posts averaged 640 reach." },
  ],
};

export const settingsOk = {
  keys: { openrouter: true, anthropic: false, openai: false, tavily: true, firecrawl: false },
  models: {
    ideas: { primary: "openrouter:google/gemma-4-31b-it:free", fallback: ["openrouter:nvidia/nemotron-3.5-lightning:free"] },
    adapt: { primary: "openrouter:google/gemma-4-26b-a4b-it:free", fallback: [] },
    humanise: { primary: "openrouter:google/gemma-4-31b-it:free", fallback: [] },
  },
  searchCalls: { tavily: 3, firecrawl: 0, total: 3 },
};

/** Calls every page makes through the nav and home screen. */
export function baseTable(opts: { voice?: unknown; weeks?: string[]; features?: unknown } = {}): ApiTable {
  const weeks = opts.weeks ?? [WEEK, "2026-W48"];
  return {
    "GET /api/voice": opts.voice ?? voiceFilled,
    "GET /api/features": opts.features ?? featureRows(),
    "GET /api/week": (route: Route) => {
      const w = new URL(route.request().url()).searchParams.get("week");
      return w ? weekState : { weeks };
    },
    "GET /api/perf": perfActive,
    "GET /api/logo": { present: false, kind: null },
    "GET /api/settings": settingsOk,
  };
}
