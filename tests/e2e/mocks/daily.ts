// Response fixtures for the daily and voice screens. Shapes follow src/app/api/** route handlers.
import type { ApiTable } from "../helpers";

export const DATE = "2026-12-05";
export const TOPIC = "Why onboarding checklists fail in week two";
export const IDEAS_PATH = "ideas/2026-12-05-why-onboarding-checklists-fail.md";
export const SLUG = "why-onboarding-checklists-fail";

export function featureRows(over: Partial<Record<string, unknown>> = {}) {
  const values: Record<string, unknown> = {
    trend_mode: false,
    humanise: true,
    carousel_render: false,
    icons: false,
    theme: "clean-light",
    variants: 2,
    length: "medium",
    linter_soft_warnings: true,
    ...over,
  };
  return Object.entries(values).map(([key, currentValue]) => ({ key, defaultValue: currentValue, currentValue }));
}

export const PERF_INACTIVE = { active: false, enabled: true, loggedCount: 4, threshold: 20, remaining: 16, ranked: [] };

export const PERF_ACTIVE = {
  active: true,
  enabled: true,
  loggedCount: 24,
  threshold: 20,
  ranked: [
    { topic: "AI ops", format: "carousel", reason: "your last 4 AI ops carousels averaged 1,200 reach" },
    { topic: "Hiring", format: "text", reason: "3 posts averaged 800 reach" },
  ],
};

export const ANGLES = [
  {
    title: "The week-two cliff",
    hooks: ["Most onboarding dies on day 8.", "Your checklist ends too early.", "Week two is where trust breaks."],
    format: "text",
    why_it_could_travel: "Every manager has seen it happen.",
    source_urls: [],
  },
  {
    title: "Checklists as a carousel",
    hooks: ["Seven slides on onboarding.", "Swipe for the fix.", "The checklist, redrawn."],
    format: "carousel",
    why_it_could_travel: "Visual and saveable.",
    source_urls: [],
  },
];

export const IDEAS_OK = { date: DATE, topic: TOPIC, path: IDEAS_PATH, angles: ANGLES, model: "openrouter:x" };

const LI_BODY = "Most onboarding dies on day 8.\n\nWeek one is a tour. Week two is the job.";
const IG_BODY = "Week two breaks trust 🚀";

export const DRAFT_RESULTS = [
  {
    platform: "linkedin",
    path: `daily/${DATE}/linkedin.md`,
    body: LI_BODY,
    passed: true,
    hard: [],
    soft: [{ id: "S1", message: "AI-tell word: leverage." }],
    variants: 0,
    humanised: true,
    notes: [],
    length: "medium",
  },
  {
    platform: "instagram",
    path: `daily/${DATE}/instagram.md`,
    body: IG_BODY,
    passed: false,
    hard: [{ id: "H1", message: "Contains an emoji." }],
    soft: [],
    variants: 0,
    humanised: true,
    notes: ["length_miss"],
    length: "medium",
  },
  {
    platform: "facebook",
    path: "",
    body: "",
    passed: false,
    hard: [],
    soft: [],
    variants: 0,
    humanised: false,
    notes: ["error: model failed"],
  },
];

export const PICK_OK = { ok: true, draftResults: DRAFT_RESULTS };

export const VARIANTS_OK = {
  variants: [
    { variant_index: 1, hook: "Most onboarding dies on day 8.", body: LI_BODY, lint: { hard: [], soft: [], passed: true } },
    {
      variant_index: 2,
      hook: "Your checklist ends too early.",
      body: "Your checklist ends too early.\n\nWeek two is the job.",
      lint: { hard: [], soft: [{ id: "S2", message: "Hook longer than 200 characters." }], passed: true },
    },
  ],
};

export const VOICE_PROFILE = "# Voice\n\n## Tone\n- Clear, direct, curious.";

/** Background calls every page makes (nav status + daily hydration). */
export function baseTable(over: ApiTable = {}): ApiTable {
  return {
    "GET /api/voice": { exists: true, content: VOICE_PROFILE },
    "GET /api/features": featureRows(),
    "GET /api/week": { weeks: [] },
    "GET /api/perf": PERF_INACTIVE,
    ...over,
  };
}
