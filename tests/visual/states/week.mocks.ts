import type { Route } from "@playwright/test";
import { WEEK } from "../mocks";

export const DATES = ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"] as const;
const CHANNELS = ["linkedin", "instagram", "facebook"] as const;
type Channel = (typeof CHANNELS)[number];

const HOOKS = [
  "Most automation projects speed up the step that was never slow.",
  "The bottleneck is the handoff, not the task.",
  "Before you buy another tool, time the waiting.",
  "A request waits two days for a reply that takes ten minutes.",
  "Count the queues, not the steps.",
  "One queue a week is enough to change a quarter.",
  "Ask the person who waits, not the person who works.",
];

function body(day: number, channel: Channel): string {
  const hook = HOOKS[day];
  if (channel === "linkedin") {
    return `${hook}\n\nThe real delay sits in the handoff between teams. Work is finished in one place and then waits for someone to notice it in another.\n\nTime the waits for one week before you change anything. The longest one is rarely where you expected.\n\nWhere does your team's work sit still the longest?`;
  }
  if (channel === "instagram") {
    return `${hook}\n\nMost delays live in handoffs.\nTime them first.\n\n#operations #automation #productivity`;
  }
  return `${hook} We automated the fast part and left the slow part alone. What is the longest wait in your process?`;
}

type Data = Record<string, unknown>;

const OVERRIDES: Record<string, Data> = {
  "0|linkedin": { status: "reviewed", edit_rating: "light" },
  "0|instagram": { lint: { hard: [], soft: [{ id: "S2", message: "Hook is longer than the visible limit." }] } },
  "0|facebook": { review_required: true, lint: { hard: [{ id: "H4", message: "Contains a banned phrase: game changer." }], soft: [] } },
  "1|linkedin": { status: "exported", edit_rating: "as-is" },
  "1|instagram": { status: "exported", format: "carousel" },
  "1|facebook": { status: "exported" },
  "2|linkedin": { status: "reviewed" },
  "2|instagram": { status: "rendered", format: "carousel" },
  "2|facebook": { review_required: true },
  "3|linkedin": { status: "reviewed" },
  "4|instagram": { status: "reviewed" },
};

function post(day: number, channel: Channel, data: Data = {}, text = body(day, channel)) {
  const date = DATES[day];
  return {
    platform: channel,
    path: `weeks/${WEEK}/days/${date}/${channel}.md`,
    data: {
      id: `${date}-${channel}`,
      platform: channel,
      status: "draft",
      topic: "Operations",
      format: "text",
      length: "medium",
      review_required: false,
      edit_rating: null,
      lint: { hard: [], soft: [] },
      ...data,
    },
    body: text,
  };
}

const BRIEF = {
  path: `weeks/${WEEK}/brief.md`,
  data: {
    goal: "Show that handoffs, not tasks, slow ops teams down",
    audience: "Ops and people leaders",
    topic: "Operations",
    angle: "Ops teams are automating the wrong step",
    key_points: ["Handoffs hide most of the waiting", "Time the waits first", "Fix one queue per week"],
    cta: "Ask readers where work waits longest",
    link: "https://example.com/handoffs",
    format: "text",
    review_required: false,
  },
  body: "",
};

const PILLAR_BODY = `Most automation projects speed up the step that was never slow.

A team buys a tool that drafts replies in seconds. The reply still reaches the customer two days later, because the request sat in a shared inbox waiting for someone to pick it up. The task took ten minutes before the tool and two minutes after. The wait did not move.

The real delay sits in the handoffs between teams. Work is finished in one place and then waits to be noticed in another. Nobody owns the gap, so nobody measures it.

Time the waits for one week before you change anything. Write down when a piece of work was ready and when the next person started on it. The longest wait is rarely where you expected.

Then fix one queue a week. Give it an owner, a visible count and a promise about how long things may sit there. Four weeks later the process is faster and nobody had to work harder.`;

const PILLAR = { path: `weeks/${WEEK}/pillar.md`, data: { model: "openrouter:google/gemma-4-31b-it:free" }, body: PILLAR_BODY };

export const filledWeek = {
  week: WEEK,
  brief: BRIEF,
  pillar: PILLAR,
  days: DATES.map((date, day) => ({
    date,
    posts: CHANNELS.map((ch) => post(day, ch, OVERRIDES[`${day}|${ch}`])),
    decks: [],
  })),
};

export const emptyWeek = { week: WEEK, brief: null, pillar: null, days: [] };
export const pillarOnlyWeek = { week: WEEK, brief: BRIEF, pillar: PILLAR, days: [] };
export const briefOnlyWeek = { week: WEEK, brief: BRIEF, pillar: null, days: [] };

const LONG_WORD = "Operationsautomationhandoffqueuemeasurementandaccountabilityframework".repeat(3);
const LONG_BODY = `${LONG_WORD}\n\n${Array.from({ length: 9 }, (_, i) => `${HOOKS[i % HOOKS.length]} The real delay sits in the handoff between teams, and it grows every time a request changes hands without an owner.`).join("\n\n")}\n\nhttps://example.com/a/very/long/link/that/does/not/break/naturally/and/keeps/going/for/a/while/handoffs-and-queues-in-operations-teams`;
const LONG_ISSUES = {
  hard: [
    { id: "H1", message: "Post is 3,412 characters. The limit for this channel is 3,000. Cut at least 412 characters before exporting." },
    { id: "H4", message: `Contains a banned phrase: ${LONG_WORD}.` },
    { id: "H7", message: "More than three links in the body." },
  ],
  soft: [
    { id: "S2", message: "Hook is longer than the visible limit, so the second half is hidden behind the fold on most phones." },
    { id: "S5", message: "Four paragraphs in a row start with the same word." },
  ],
};

export const longWeek = {
  week: WEEK,
  brief: {
    ...BRIEF,
    data: {
      ...BRIEF.data,
      goal: `Show that handoffs, not tasks, slow ops teams down, and give leaders one concrete measurement they can run next week without buying anything: ${LONG_WORD}`,
      topic: "Operations automation, handoffs and queue measurement for mid-sized service teams",
    },
  },
  pillar: { ...PILLAR, body: `${LONG_WORD}\n\n${Array.from({ length: 6 }, () => PILLAR_BODY).join("\n\n")}` },
  days: DATES.map((date, day) => ({
    date,
    posts: CHANNELS.map((ch) =>
      day === 0
        ? post(day, ch, { lint: LONG_ISSUES, review_required: true, topic: "Operations automation, handoffs and queue measurement for mid-sized service teams" }, LONG_BODY)
        : post(day, ch, OVERRIDES[`${day}|${ch}`]),
    ),
    decks: [],
  })),
};

export function weekGet(state: unknown, weeks: string[] = [WEEK, "2026-W48"]) {
  return (route: Route) => (new URL(route.request().url()).searchParams.get("week") ? state : { weeks });
}

export const perfBelow = { enabled: true, active: false, loggedCount: 0, threshold: 20, entries: [], ranked: [] };

const entry = (day: number, channel: Channel, reach: number, followers: number) => ({
  date: DATES[day],
  post_id: `${WEEK}-${DATES[day]}-${channel}`,
  platform: channel,
  topic: "Operations",
  format: "text",
  length: "medium",
  edit_rating: "light",
  reach,
  followers,
});

export const perfRanked = {
  enabled: true,
  active: true,
  loggedCount: 24,
  threshold: 20,
  entries: [
    entry(0, "linkedin", 1840, 2310),
    entry(0, "instagram", 640, 980),
    entry(1, "linkedin", 2210, 2318),
    entry(1, "instagram", 1200, 991),
    entry(1, "facebook", 310, 455),
  ],
  ranked: [
    { topic: "AI", format: "carousel", count: 4, avgReach: 1200, avgEditRating: 2.5, reason: "Your last 4 AI carousels averaged 1,200 reach." },
    { topic: "Operations", format: "text", count: 3, avgReach: 640, reason: "Your last 3 Operations text posts averaged 640 reach." },
    { topic: "Hiring", format: "text", count: 3, avgReach: 410, reason: "Your last 3 Hiring text posts averaged 410 reach." },
  ],
};

export const perfLong = {
  ...perfRanked,
  loggedCount: 1240,
  entries: [entry(0, "linkedin", 123456789, 987654321), entry(0, "instagram", 640, 980)],
  ranked: [
    {
      topic: "Operations automation, handoffs and queue measurement for mid-sized service teams",
      format: "carousel",
      count: 128,
      avgReach: 1234567,
      reason: `Your last 128 carousels on ${LONG_WORD} averaged 1,234,567 reach, well above everything else you post.`,
    },
    ...perfRanked.ranked,
  ],
};
