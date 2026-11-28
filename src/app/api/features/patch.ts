// Pure rules for changing config/features.json from settings or carousel screens. No file access here.
import { CARDS, CORNERS, PADDINGS, THEME_NAMES } from "../../../lib/deck";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

export const ALLOWED_KEYS = [
  "trend_mode",
  "humanise",
  "carousel_render",
  "icons",
  "theme",
  "styling",
  "logo",
  "variants",
  "length",
  "performance_loop",
  "linter_soft_warnings",
] as const;

const LOGO_CORNERS = ["top-left", "top-right", "bottom-left", "bottom-right"] as const;
const LOGO_SIZES = ["small", "medium", "large"] as const;
const LENGTH_TIERS = ["short", "medium", "long"] as const;

const BOOLEAN_LABELS: Partial<Record<(typeof ALLOWED_KEYS)[number], string>> = {
  trend_mode: "Trend mode",
  humanise: "Humanise",
  carousel_render: "Carousel rendering",
  icons: "Icons",
  linter_soft_warnings: "Linter soft warnings",
};

export type PatchResult = { ok: true; next: Obj } | { ok: false; message: string };

export function applyFeaturePatch(current: Obj, patch: unknown): PatchResult {
  if (!isObj(patch)) return { ok: false, message: "Send the changes as a JSON object." };
  const keys = Object.keys(patch);
  if (keys.length === 0) return { ok: false, message: "Nothing to change." };
  const unknown = keys.filter((k) => !(ALLOWED_KEYS as readonly string[]).includes(k));
  if (unknown.length > 0) {
    return { ok: false, message: `These settings cannot be changed here: ${unknown.join(", ")}.` };
  }
  const next: Obj = { ...current };

  for (const [key, label] of Object.entries(BOOLEAN_LABELS)) {
    if (key in patch) {
      if (typeof patch[key] !== "boolean") return { ok: false, message: `${label} must be on or off.` };
      next[key] = patch[key];
    }
  }

  if ("theme" in patch) {
    if (typeof patch.theme !== "string" || !(THEME_NAMES as readonly string[]).includes(patch.theme)) {
      return { ok: false, message: `Theme must be one of: ${THEME_NAMES.join(", ")}.` };
    }
    next.theme = patch.theme;
  }

  if ("styling" in patch) {
    const s = patch.styling;
    const groups: Record<string, readonly string[]> = { corner: CORNERS, card: CARDS, padding: PADDINGS };
    if (!isObj(s) || Object.keys(s).length === 0) return { ok: false, message: "Styling needs corner, card or padding." };
    const merged: Obj = { ...(isObj(current.styling) ? current.styling : {}) };
    for (const [k, v] of Object.entries(s)) {
      if (!(k in groups)) return { ok: false, message: `Unknown styling option: ${k}.` };
      if (typeof v !== "string" || !groups[k].includes(v)) {
        return { ok: false, message: `${k} must be one of: ${groups[k].join(", ")}.` };
      }
      merged[k] = v;
    }
    next.styling = merged;
  }

  if ("logo" in patch) {
    const l = patch.logo;
    if (!isObj(l) || Object.keys(l).length === 0) {
      return { ok: false, message: "Logo needs at least one option to update." };
    }
    const merged: Obj = { ...(isObj(current.logo) ? current.logo : {}) };
    for (const [k, v] of Object.entries(l)) {
      if (k === "enabled" || k === "all_slides") {
        if (typeof v !== "boolean") return { ok: false, message: `Logo ${k} must be on or off.` };
        merged[k] = v;
      } else if (k === "corner") {
        if (typeof v !== "string" || !(LOGO_CORNERS as readonly string[]).includes(v)) {
          return { ok: false, message: `Logo corner must be one of: ${LOGO_CORNERS.join(", ")}.` };
        }
        merged[k] = v;
      } else if (k === "size") {
        if (typeof v !== "string" || !(LOGO_SIZES as readonly string[]).includes(v)) {
          return { ok: false, message: `Logo size must be one of: ${LOGO_SIZES.join(", ")}.` };
        }
        merged[k] = v;
      } else if (k === "opacity") {
        if (typeof v !== "number" || !Number.isFinite(v) || v < 0.6 || v > 1) {
          return { ok: false, message: "Logo opacity must be a number between 0.6 and 1." };
        }
        merged[k] = v;
      } else {
        return { ok: false, message: `Unknown logo option: ${k}.` };
      }
    }
    next.logo = merged;
  }

  if ("variants" in patch) {
    const v = patch.variants;
    if (typeof v !== "number" || !Number.isInteger(v) || (v !== 1 && v !== 2 && v !== 3)) {
      return { ok: false, message: "Variants must be 1, 2 or 3." };
    }
    next.variants = v;
  }

  if ("length" in patch) {
    if (typeof patch.length !== "string" || !(LENGTH_TIERS as readonly string[]).includes(patch.length)) {
      return { ok: false, message: `Length must be one of: ${LENGTH_TIERS.join(", ")}.` };
    }
    next.length = patch.length;
  }

  if ("performance_loop" in patch) {
    const p = patch.performance_loop;
    if (!isObj(p) || Object.keys(p).length === 0) {
      return { ok: false, message: "Performance loop needs at least one option to update." };
    }
    const merged: Obj = { ...(isObj(current.performance_loop) ? current.performance_loop : {}) };
    for (const [k, v] of Object.entries(p)) {
      if (k === "enabled") {
        if (typeof v !== "boolean") return { ok: false, message: "Performance loop enabled must be on or off." };
        merged[k] = v;
      } else if (k === "min_posts" || k === "min_group") {
        if (typeof v !== "number" || !Number.isInteger(v) || v < 1) {
          return { ok: false, message: `Performance loop ${k} must be a positive integer.` };
        }
        merged[k] = v;
      } else {
        return { ok: false, message: `Unknown performance loop option: ${k}.` };
      }
    }
    next.performance_loop = merged;
  }

  return { ok: true, next };
}
