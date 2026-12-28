import type { FeaturesConfig } from "../../lib/config/schemas";
import type { SwitchRow } from "../../lib/features/switches";
import { CARDS, CORNERS, PADDINGS } from "../../lib/deck/styling";
import { THEME_NAMES } from "../../lib/deck/themes";
import { FEATURE_DEFAULTS } from "../../lib/features/defaults";

export type FeatureState = FeaturesConfig;
export type FeatureKey = keyof FeatureState;
export type BoolKey = "trend_mode" | "humanise" | "carousel_render" | "icons" | "linter_soft_warnings";
export type ModelRoute = { primary: string; fallback: string[] };
export type FieldName = "min_posts" | "min_group" | "opacity";
export type FieldErrors = Partial<Record<FieldName, string>>;

type Rec = Record<string, unknown>;

export const DEFAULT_STATE: FeatureState = FEATURE_DEFAULTS;
export const KEY_FIELDS = ["openrouter", "anthropic", "openai", "tavily", "firecrawl"] as const;
export type KeyField = (typeof KEY_FIELDS)[number];
export const LOGO_CORNERS = ["top-left", "top-right", "bottom-left", "bottom-right"] as const;
export const SIZES = PADDINGS;
export const LENGTHS = ["short", "medium", "long"] as const;
export const VARIANT_COUNTS = [1, 2, 3] as const;
export const TASK_ORDER = ["ideas", "pillar", "adapt", "slides", "humanise", "variants"];

export const FEATURE_LABELS: Record<FeatureKey, string> = {
  trend_mode: "Trend mode",
  humanise: "Humanise",
  linter_soft_warnings: "Linter soft warnings",
  variants: "Variants per post",
  length: "Default length tier",
  carousel_render: "Carousel rendering",
  icons: "Icons",
  theme: "Theme",
  styling: "Carousel styling",
  logo: "Logo overlay",
  performance_loop: "Performance loop",
};
const FEATURE_ORDER = Object.keys(FEATURE_LABELS) as FeatureKey[];

export const label = (id: string) => id[0].toUpperCase() + id.slice(1).replace("-", " ");
export const opts = <V extends string>(ids: readonly V[]) => ids.map((value) => ({ value, label: label(value) }));
export const onOff = (v: boolean) => (v ? "On" : "Off");

export const isRecord = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
const rec = (v: unknown): Rec => (isRecord(v) ? v : {});
const oneOf = <T,>(list: readonly T[], v: unknown, fb: T): T => (list.includes(v as T) ? (v as T) : fb);
const bool = (v: unknown, fb: boolean) => (typeof v === "boolean" ? v : fb);
const posInt = (v: unknown, fb: number) => (typeof v === "number" && Number.isInteger(v) && v >= 1 ? v : fb);
const opacityOf = (v: unknown, fb: number) =>
  typeof v === "number" && Number.isFinite(v) && v >= 0.6 && v <= 1 ? Math.round(v * 100) / 100 : fb;

export function extractFeatureState(rows: readonly SwitchRow[], which: "currentValue" | "defaultValue"): FeatureState {
  const D = DEFAULT_STATE;
  const by = new Map<string, unknown>(rows.map((row) => [row.key, row[which]]));
  const s = rec(by.get("styling"));
  const l = rec(by.get("logo"));
  const p = rec(by.get("performance_loop"));
  return {
    trend_mode: bool(by.get("trend_mode"), D.trend_mode),
    humanise: bool(by.get("humanise"), D.humanise),
    carousel_render: bool(by.get("carousel_render"), D.carousel_render),
    icons: bool(by.get("icons"), D.icons),
    linter_soft_warnings: bool(by.get("linter_soft_warnings"), D.linter_soft_warnings),
    theme: oneOf(THEME_NAMES, by.get("theme"), D.theme),
    styling: {
      corner: oneOf(CORNERS, s.corner, D.styling.corner),
      card: oneOf(CARDS, s.card, D.styling.card),
      padding: oneOf(PADDINGS, s.padding, D.styling.padding),
    },
    logo: {
      enabled: bool(l.enabled, D.logo.enabled),
      corner: oneOf(LOGO_CORNERS, l.corner, D.logo.corner),
      size: oneOf(SIZES, l.size, D.logo.size),
      opacity: opacityOf(l.opacity, D.logo.opacity),
      all_slides: bool(l.all_slides, D.logo.all_slides),
    },
    variants: oneOf(VARIANT_COUNTS, by.get("variants"), D.variants),
    length: oneOf(LENGTHS, by.get("length"), D.length),
    performance_loop: {
      enabled: bool(p.enabled, D.performance_loop.enabled),
      min_posts: posInt(p.min_posts, D.performance_loop.min_posts),
      min_group: posInt(p.min_group, D.performance_loop.min_group),
    },
  };
}

export type SettingsDetails = {
  keys: Record<KeyField, boolean>;
  models: Record<string, ModelRoute>;
  searchCalls: { tavily: number; firecrawl: number; total: number };
};

export function parseSettings(json: unknown): SettingsDetails {
  const root = rec(json);
  const keys = rec(root.keys);
  const calls = rec(root.searchCalls);
  const models: Record<string, ModelRoute> = {};
  for (const [task, route] of Object.entries(rec(root.models))) {
    if (!isRecord(route)) continue;
    models[task] = {
      primary: typeof route.primary === "string" ? route.primary : "",
      fallback: Array.isArray(route.fallback) ? route.fallback.filter((item): item is string => typeof item === "string") : [],
    };
  }
  const count = (v: unknown) => (typeof v === "number" ? v : 0);
  return {
    keys: Object.fromEntries(KEY_FIELDS.map((k) => [k, keys[k] === true])) as Record<KeyField, boolean>,
    models,
    searchCalls: { tavily: count(calls.tavily), firecrawl: count(calls.firecrawl), total: count(calls.total) },
  };
}

export function orderedTasks(models: Record<string, ModelRoute>): string[] {
  return [...TASK_ORDER.filter((t) => t in models), ...Object.keys(models).filter((t) => !TASK_ORDER.includes(t))];
}

export const stylingText = (s: FeatureState["styling"]) => `${label(s.corner)}, ${label(s.card).toLowerCase()}, ${s.padding} padding`;
export const logoText = (l: FeatureState["logo"]) =>
  `${onOff(l.enabled)}, ${label(l.corner).toLowerCase()}, ${l.size}, opacity ${l.opacity.toFixed(2)}, ${l.all_slides ? "every slide" : "cover and closing slides"}`;

export function changedFeatures(form: FeatureState, saved: FeatureState, minPosts: string, minGroup: string): FeatureKey[] {
  const same = (key: FeatureKey) => {
    if (key === "performance_loop") {
      const s = saved.performance_loop;
      return form.performance_loop.enabled === s.enabled && minPosts.trim() === String(s.min_posts) && minGroup.trim() === String(s.min_group);
    }
    return JSON.stringify(form[key]) === JSON.stringify(saved[key]);
  };
  return FEATURE_ORDER.filter((key) => !same(key));
}

export function unsavedSummary(changed: readonly FeatureKey[]): string {
  if (changed.length === 0) return "No unsaved changes";
  return changed.length === 1 ? "1 unsaved change" : `${changed.length} unsaved changes`;
}

export type FeatureCheck = { ok: true; payload: FeatureState } | { ok: false; errors: FieldErrors };

export function checkFeatures(form: FeatureState, minPostsInput: string, minGroupInput: string): FeatureCheck {
  const errors: FieldErrors = {};
  const minPosts = Number(minPostsInput);
  const minGroup = Number(minGroupInput);
  const opacity = Math.round(form.logo.opacity * 100) / 100;
  if (!Number.isInteger(minPosts) || minPosts < 1) errors.min_posts = "Minimum logged posts must be a whole number of at least 1.";
  if (!Number.isInteger(minGroup) || minGroup < 1) errors.min_group = "Minimum posts per group must be a whole number of at least 1.";
  if (!Number.isFinite(opacity) || opacity < 0.6 || opacity > 1) errors.opacity = "Logo opacity must be a number between 0.6 and 1.0.";
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    payload: {
      ...form,
      logo: { ...form.logo, opacity },
      performance_loop: { enabled: form.performance_loop.enabled, min_posts: minPosts, min_group: minGroup },
    },
  };
}
