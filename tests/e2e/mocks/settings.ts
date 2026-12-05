// Response fixtures for the settings page, nav rail and home overview.
// Shapes mirror src/app/api/{features,settings,voice,week}/route.ts.
import type { ApiTable } from "../helpers";

export type Features = {
  trend_mode: boolean;
  humanise: boolean;
  carousel_render: boolean;
  icons: boolean;
  theme: "clean-light" | "dark-tech" | "warm-paper";
  styling: { corner: string; card: string; padding: string };
  logo: { enabled: boolean; corner: string; size: string; opacity: number; all_slides: boolean };
  variants: 1 | 2 | 3;
  length: "short" | "medium" | "long";
  performance_loop: { enabled: boolean; min_posts: number; min_group: number };
  linter_soft_warnings: boolean;
};

export const DEFAULTS: Features = {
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

/** GET /api/features rows: [{ key, defaultValue, currentValue }], in defaults key order. */
export function switchRows(current: Features = DEFAULTS, defaults: Features = DEFAULTS) {
  return (Object.keys(defaults) as (keyof Features)[]).map((key) => ({
    key,
    defaultValue: defaults[key],
    currentValue: current[key],
  }));
}

/** The exact body the settings page PATCHes: the full feature state, keys in form order. */
export function patchBody(f: Features) {
  return {
    trend_mode: f.trend_mode,
    humanise: f.humanise,
    carousel_render: f.carousel_render,
    icons: f.icons,
    linter_soft_warnings: f.linter_soft_warnings,
    theme: f.theme,
    styling: f.styling,
    logo: f.logo,
    variants: f.variants,
    length: f.length,
    performance_loop: f.performance_loop,
  };
}

export const SETTINGS = {
  keys: { openrouter: true, anthropic: false, openai: false, tavily: true, firecrawl: false },
  models: {
    // Out of TASK_ORDER on purpose: the page must reorder known tasks and append unknown ones.
    variants: { primary: "openrouter:nvidia/nemotron-3.5-lightning:free", fallback: [] },
    custom_task: { primary: "anthropic:custom-model", fallback: ["openrouter:x/y:free"] },
    ideas: {
      primary: "openrouter:google/gemma-4-31b-it:free",
      fallback: ["openrouter:nvidia/nemotron-3.5-lightning:free", "openrouter:google/gemma-4-26b-a4b-it:free"],
    },
  },
  searchCalls: { tavily: 4, firecrawl: 1, total: 5 },
  searchCallsScope: "session",
};

/** Calls the nav rail makes on every page. */
export function railTable(opts: { voice?: boolean; weeks?: string[]; features?: Features } = {}): ApiTable {
  return {
    "GET /api/voice": { exists: opts.voice ?? true, content: "# Voice" },
    "GET /api/week": { weeks: opts.weeks ?? ["2026-W49", "2026-W48"] },
    "GET /api/features": switchRows(opts.features ?? DEFAULTS),
  };
}
