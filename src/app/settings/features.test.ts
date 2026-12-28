import { describe, expect, it } from "vitest";
import { FEATURE_DEFAULTS } from "../../lib/features/defaults";
import {
  DEFAULT_STATE,
  changedFeatures,
  checkFeatures,
  extractFeatureState,
  label,
  logoText,
  orderedTasks,
  parseSettings,
  stylingText,
  unsavedSummary,
  type FeatureState,
} from "./features";

const rows = (current: Record<string, unknown>) =>
  Object.entries(FEATURE_DEFAULTS).map(([key, defaultValue]) => ({ key, defaultValue, currentValue: key in current ? current[key] : defaultValue }));

describe("extractFeatureState", () => {
  it("reads current and default values from the rows", () => {
    const list = rows({ humanise: false, variants: 3, theme: "warm-paper", logo: { enabled: true, corner: "bottom-left", size: "large", opacity: 0.75, all_slides: true } });
    expect(extractFeatureState(list, "defaultValue")).toEqual(DEFAULT_STATE);
    expect(extractFeatureState(list, "currentValue")).toEqual({
      ...DEFAULT_STATE,
      humanise: false,
      variants: 3,
      theme: "warm-paper",
      logo: { enabled: true, corner: "bottom-left", size: "large", opacity: 0.75, all_slides: true },
    });
  });

  it("falls back to the default for missing or invalid values", () => {
    const state = extractFeatureState(
      [
        { key: "variants", defaultValue: 2, currentValue: 7 },
        { key: "theme", defaultValue: "clean-light", currentValue: "neon" },
        { key: "logo", defaultValue: {}, currentValue: { opacity: 0.2, corner: "middle" } },
        { key: "performance_loop", defaultValue: {}, currentValue: { min_posts: 0, min_group: 2.5 } },
        { key: "styling", defaultValue: {}, currentValue: "round" },
      ],
      "currentValue",
    );
    expect(state).toEqual(DEFAULT_STATE);
  });

  it("rounds opacity to two decimals", () => {
    const state = extractFeatureState([{ key: "logo", defaultValue: {}, currentValue: { opacity: 0.7499999 } }], "currentValue");
    expect(state.logo.opacity).toBe(0.75);
  });
});

describe("parseSettings", () => {
  it("treats only an exact true as a set key", () => {
    const parsed = parseSettings({ keys: { openrouter: "sk-or-leaked", anthropic: 1, tavily: true } });
    expect(parsed.keys).toEqual({ openrouter: false, anthropic: false, openai: false, tavily: true, firecrawl: false });
  });

  it("keeps string fallbacks only and ignores malformed routes", () => {
    const parsed = parseSettings({ models: { ideas: { primary: "a:b", fallback: ["c:d", 3, null] }, broken: "x", bare: {} } });
    expect(parsed.models).toEqual({ ideas: { primary: "a:b", fallback: ["c:d"] }, bare: { primary: "", fallback: [] } });
  });

  it("defaults counters to 0 and survives a non-object body", () => {
    expect(parseSettings({ searchCalls: { tavily: 4, firecrawl: "1" } }).searchCalls).toEqual({ tavily: 4, firecrawl: 0, total: 0 });
    expect(parseSettings(null)).toEqual({
      keys: { openrouter: false, anthropic: false, openai: false, tavily: false, firecrawl: false },
      models: {},
      searchCalls: { tavily: 0, firecrawl: 0, total: 0 },
    });
  });
});

describe("orderedTasks", () => {
  it("lists known tasks in pipeline order, then the rest as found", () => {
    const route = { primary: "a:b", fallback: [] };
    expect(orderedTasks({ variants: route, custom_task: route, ideas: route, zeta: route })).toEqual(["ideas", "variants", "custom_task", "zeta"]);
  });
});

describe("changedFeatures", () => {
  const saved: FeatureState = DEFAULT_STATE;

  it("is empty when the form matches what is saved", () => {
    expect(changedFeatures(saved, saved, "20", "3")).toEqual([]);
    expect(unsavedSummary([])).toBe("No unsaved changes");
  });

  it("lists changed features in page order", () => {
    const form: FeatureState = { ...saved, icons: true, trend_mode: true, styling: { ...saved.styling, card: "shadow" } };
    const changed = changedFeatures(form, saved, "20", "3");
    expect(changed).toEqual(["trend_mode", "icons", "styling"]);
    expect(unsavedSummary(changed)).toBe("3 unsaved changes");
    expect(unsavedSummary(["icons"])).toBe("1 unsaved change");
  });

  it("counts the typed thresholds, including an emptied field", () => {
    expect(changedFeatures(saved, saved, "25", "3")).toEqual(["performance_loop"]);
    expect(changedFeatures(saved, saved, "20", "")).toEqual(["performance_loop"]);
    expect(changedFeatures(saved, saved, " 20 ", "3")).toEqual([]);
    const off: FeatureState = { ...saved, performance_loop: { ...saved.performance_loop, enabled: false } };
    expect(changedFeatures(off, saved, "20", "3")).toEqual(["performance_loop"]);
  });
});

describe("checkFeatures", () => {
  it("builds the PATCH body with parsed thresholds", () => {
    const form: FeatureState = { ...DEFAULT_STATE, performance_loop: { enabled: false, min_posts: 20, min_group: 3 } };
    expect(checkFeatures(form, "25", "4")).toEqual({
      ok: true,
      payload: { ...DEFAULT_STATE, performance_loop: { enabled: false, min_posts: 25, min_group: 4 } },
    });
  });

  it.each([
    ["", "3", "min_posts"],
    ["0", "3", "min_posts"],
    ["2.5", "3", "min_posts"],
    ["abc", "3", "min_posts"],
    ["20", "", "min_group"],
    ["20", "-3", "min_group"],
  ] as const)("rejects min_posts=%j min_group=%j on %s", (posts, group, field) => {
    const result = checkFeatures(DEFAULT_STATE, posts, group);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(Object.keys(result.errors)).toEqual([field]);
  });

  it("reports every invalid field at once with a fix", () => {
    const form: FeatureState = { ...DEFAULT_STATE, logo: { ...DEFAULT_STATE.logo, opacity: 0.3 } };
    expect(checkFeatures(form, "", "")).toEqual({
      ok: false,
      errors: {
        min_posts: "Minimum logged posts must be a whole number of at least 1.",
        min_group: "Minimum posts per group must be a whole number of at least 1.",
        opacity: "Logo opacity must be a number between 0.6 and 1.0.",
      },
    });
  });

  it("rounds opacity in the payload", () => {
    const form: FeatureState = { ...DEFAULT_STATE, logo: { ...DEFAULT_STATE.logo, opacity: 0.7000000001 } };
    const result = checkFeatures(form, "20", "3");
    expect(result.ok && result.payload.logo.opacity).toBe(0.7);
  });
});

describe("labels", () => {
  it("turns ids into readable words", () => {
    expect(label("very-rounded")).toBe("Very rounded");
    expect(stylingText(DEFAULT_STATE.styling)).toBe("Rounded, flat, medium padding");
    expect(logoText(DEFAULT_STATE.logo)).toBe("Off, top right, small, opacity 1.00, cover and closing slides");
    expect(logoText({ enabled: true, corner: "bottom-left", size: "large", opacity: 0.75, all_slides: true })).toBe("On, bottom left, large, opacity 0.75, every slide");
  });
});
