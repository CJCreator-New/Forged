import { describe, expect, it } from "vitest";
import { THEMES as THEME_PALETTES } from "../../lib/deck/themes";
import {
  badColorFields,
  basePaletteOf,
  clampIndex,
  colorOverrides,
  DEFAULT_SETTINGS,
  EMPTY_COLORS,
  FEATURES_LOAD_ERROR,
  initialSettings,
  previewPalette,
  sampleSlides,
  settingsFromRows,
  str,
  type FeatureRow,
} from "./options";

const row = (key: string, currentValue: unknown): FeatureRow => ({ key, defaultValue: currentValue, currentValue });

describe("settingsFromRows", () => {
  it("falls back to defaults when rows are missing", () => {
    expect(settingsFromRows([])).toEqual(DEFAULT_SETTINGS);
  });

  it("reads switches, theme and styling", () => {
    const rows = [
      row("carousel_render", true),
      row("icons", true),
      row("logo", { enabled: true, corner: "top-right" }),
      row("theme", "dark-tech"),
      row("styling", { corner: "square", card: "shadow", padding: "large" }),
    ];
    expect(settingsFromRows(rows)).toEqual({ render: true, icons: true, logoOn: true, theme: "dark-tech", corner: "square", card: "shadow", padding: "large" });
  });

  it("ignores unknown or malformed values", () => {
    const rows = [row("carousel_render", "yes"), row("logo", null), row("theme", "neon"), row("styling", { corner: "round", card: 3 })];
    expect(settingsFromRows(rows)).toEqual(DEFAULT_SETTINGS);
  });
});

describe("initialSettings", () => {
  it("seeds the form from the server rows with no error", () => {
    expect(initialSettings([row("carousel_render", true), row("theme", "warm-paper")])).toEqual({
      settings: { ...DEFAULT_SETTINGS, render: true, theme: "warm-paper" },
      loadError: "",
    });
  });

  it("shows the defaults and the load error when the server could not read the rows", () => {
    expect(initialSettings(null)).toEqual({ settings: DEFAULT_SETTINGS, loadError: FEATURES_LOAD_ERROR });
  });
});

describe("colours", () => {
  it("flags only non-empty invalid hex fields", () => {
    const bad = badColorFields({ bg: "#12", text: "", accent: "#AABBCC", muted: "red" });
    expect(bad.map(([k]) => k)).toEqual(["bg", "muted"]);
  });

  it("sends only filled-in overrides", () => {
    expect(colorOverrides({ ...EMPTY_COLORS, accent: "#112233" })).toEqual({ accent: "#112233" });
    expect(colorOverrides(EMPTY_COLORS)).toEqual({});
  });

  it("uses valid overrides and the theme for the rest", () => {
    const base = THEME_PALETTES["warm-paper"];
    expect(basePaletteOf("warm-paper")).toBe(base);
    expect(previewPalette("warm-paper", { bg: "#000000", text: "#zzz", accent: "", muted: "#ABCDEF" })).toEqual({
      bg: "#000000",
      text: base.text,
      accent: base.accent,
      muted: "#ABCDEF",
    });
  });
});

describe("sampleSlides", () => {
  it("uses placeholder copy when the form is empty", () => {
    const [hook, , cta] = sampleSlides("  ", "", "instagram");
    expect(hook.title).toBe("Why repeatable systems beat bursts of inspiration");
    expect(hook.body).toMatch(/^A clean 4:5 editorial frame/);
    expect(cta.body).toBe("Formatted for Instagram 4:5 portrait export.");
  });

  it("reflects the trimmed angle and topic", () => {
    const [hook] = sampleSlides(" My angle ", " Ops ", "linkedin");
    expect(hook.title).toBe("My angle");
    expect(hook.body).toBe("Topic: Ops\nSwipe through to see the framework.");
  });
});

describe("helpers", () => {
  it("clamps the slide index", () => {
    expect(clampIndex(-1, 3)).toBe(0);
    expect(clampIndex(1, 3)).toBe(1);
    expect(clampIndex(9, 3)).toBe(2);
  });

  it("keeps only strings", () => {
    expect(str("a")).toBe("a");
    expect(str(1)).toBeNull();
  });
});
