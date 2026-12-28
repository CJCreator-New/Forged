import { describe, expect, it } from "vitest";
import type { Deck } from "../../lib/deck/schema";
import { THEMES as THEME_PALETTES } from "../../lib/deck/themes";
import {
  applyDeckResponse,
  badColorFields,
  basePaletteOf,
  bodyLine,
  CHANNELS,
  clampIndex,
  colorOverrides,
  colorSummary,
  CORNERS,
  deckRef,
  DEFAULT_SETTINGS,
  EMPTY_COLORS,
  FEATURES_LOAD_ERROR,
  folderOf,
  initialSettings,
  initialStage,
  isPrefilled,
  labelOf,
  logoSummary,
  plural,
  previewPalette,
  previewState,
  renderGate,
  sampleSlides,
  settingsFromRows,
  stageStates,
  str,
  type FeatureRow,
  type SavedDeckState,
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

describe("stages", () => {
  it("starts on the look unless the page was prefilled", () => {
    expect(initialStage(isPrefilled("", "", ""))).toBe("look");
    expect(initialStage(isPrefilled("", "", "post"))).toBe("look");
    expect(initialStage(isPrefilled("", "", "carousel"))).toBe("slides");
    expect(initialStage(isPrefilled("AI ops", "", ""))).toBe("slides");
    expect(initialStage(isPrefilled("", "An angle", ""))).toBe("slides");
  });

  it("marks one stage current and the others by what exists", () => {
    expect(stageStates("look", 0, 0)).toEqual({ look: "current", slides: "todo", render: "todo" });
    expect(stageStates("slides", 0, 0)).toEqual({ look: "done", slides: "current", render: "todo" });
    expect(stageStates("render", 7, 0)).toEqual({ look: "done", slides: "done", render: "current" });
    expect(stageStates("look", 7, 8)).toEqual({ look: "current", slides: "done", render: "done" });
  });
});

describe("renderGate", () => {
  it("is on only when the switch is on and saved", () => {
    expect(renderGate(true, true)).toBe("on");
    expect(renderGate(true, false)).toBe("unsaved");
    expect(renderGate(false, false)).toBe("off");
    expect(renderGate(false, true)).toBe("off");
  });
});

describe("summaries", () => {
  it("labelOf returns the label, or the raw value when unknown", () => {
    expect(labelOf(CORNERS, "very-rounded")).toBe("Very rounded");
    expect(labelOf(CHANNELS, "linkedin")).toBe("LinkedIn");
    expect(labelOf([], "x")).toBe("x");
  });

  it("plural picks the noun by count", () => {
    expect(plural(1, "file", "files")).toBe("1 file");
    expect(plural(0, "file", "files")).toBe("0 files");
    expect(plural(8, "file", "files")).toBe("8 files");
  });

  it("colorSummary counts custom colours and puts invalid ones first", () => {
    expect(colorSummary(EMPTY_COLORS)).toEqual({ text: "Theme colours", bad: false });
    expect(colorSummary({ ...EMPTY_COLORS, accent: "#ff0000", text: "#00ff00" })).toEqual({ text: "2 custom", bad: false });
    expect(colorSummary({ ...EMPTY_COLORS, accent: "#ff0000", bg: "#12" })).toEqual({ text: "1 to fix", bad: true });
  });

  it("logoSummary joins the switch and the file kind", () => {
    expect(logoSummary(false, { present: false, kind: null })).toBe("Off · no file");
    expect(logoSummary(true, { present: true, kind: "png" })).toBe("On · PNG file");
    expect(logoSummary(false, { present: true, kind: "svg" })).toBe("Off · SVG file");
    expect(logoSummary(true, { present: true, kind: null })).toBe("On · no file");
  });

  it("folderOf returns the folder of the first file under content", () => {
    expect(folderOf(["daily/2026-11-24/renders/linkedin/slide-01.png", "daily/2026-11-24/renders/linkedin/deck.pdf"])).toBe("content/daily/2026-11-24/renders/linkedin");
    expect(folderOf(["slide-01.png"])).toBe("content");
    expect(folderOf([])).toBe("content");
  });

  it("bodyLine joins the lines of a slide body and drops blank ones", () => {
    expect(bodyLine("Where work waits\nWhy nobody sees it")).toBe("Where work waits · Why nobody sees it");
    expect(bodyLine(" one \n\n two ")).toBe("one · two");
    expect(bodyLine("")).toBe("");
  });

  it("deckRef names the date and channel, or says the date is missing", () => {
    expect(deckRef("2026-11-24", "linkedin")).toBe("2026-11-24 · LinkedIn");
    expect(deckRef("", "facebook")).toBe("no date yet · Facebook");
  });
});

function makeDeck(overrides: Partial<Deck> = {}): Deck {
  return {
    deck_id: "2026-11-24-linkedin",
    channel: "linkedin",
    size: { w: 1080, h: 1350 },
    theme: "warm-paper",
    colors: { bg: "#111111", text: "#eeeeee", accent: "#ff5500", muted: "#888888" },
    styling: { corner: "square", card: "outlined", padding: "large" },
    icons_on: true,
    logo_on: true,
    slides: Array.from({ length: 7 }, (_, i) => ({
      type: i === 0 ? "cover" : i === 6 ? "cta" : "point",
      title: `Saved slide ${i + 1}`,
      body: "Saved body",
      icon: null,
    })),
    ...overrides,
  };
}

describe("applyDeckResponse", () => {
  const errFallback = (d: unknown) => (d && typeof d === "object" && "error" in d ? String(d.error) : "fallback");

  it("replaces the deck and resets slide index on success", () => {
    const first = makeDeck();
    const second = makeDeck({ deck_id: "2026-11-25-instagram", channel: "instagram" });
    const prev: SavedDeckState = { deck: first, path: "daily/2026-11-24/decks/linkedin-deck.json", activeSlideIdx: 3, skipped: true };
    const result = applyDeckResponse(prev, { ok: true, data: { skipped: false, path: "daily/2026-11-25/decks/instagram-deck.json", deck: second } }, errFallback);
    expect(result).toEqual({
      next: { deck: second, path: "daily/2026-11-25/decks/instagram-deck.json", activeSlideIdx: 0, skipped: false },
      error: "",
      replaced: true,
    });
  });

  it("preserves the first deck when a second make slides request fails", () => {
    const first = makeDeck();
    const prev: SavedDeckState = { deck: first, path: "daily/2026-11-24/decks/linkedin-deck.json", activeSlideIdx: 2, skipped: false };

    const httpFail = applyDeckResponse(prev, { ok: false, data: { error: "Conflict" } }, errFallback);
    expect(httpFail).toEqual({ next: prev, error: "Conflict", replaced: false });

    const modelFail = applyDeckResponse(prev, { ok: true, data: { skipped: false, error: "Invalid deck.", errors: ["Bad JSON."] } }, errFallback);
    expect(modelFail).toEqual({ next: prev, error: "Invalid deck. Bad JSON.", replaced: false });

    const skipped = applyDeckResponse(prev, { ok: true, data: { skipped: true } }, errFallback);
    expect(skipped).toEqual({ next: { ...prev, skipped: true }, error: "", replaced: false });
  });
});

describe("previewState", () => {
  it("returns live form state and sample slides when no deck is saved", () => {
    const formPalette = THEME_PALETTES["clean-light"];
    const result = previewState(null, DEFAULT_SETTINGS, formPalette, "facebook", "My angle", "My topic");
    expect(result.isSample).toBe(true);
    expect(result.channel).toBe("facebook");
    expect(result.palette).toBe(formPalette);
    expect(result.settings).toBe(DEFAULT_SETTINGS);
    expect(result.slides[0].title).toBe("My angle");
  });

  it("returns the saved deck slides, styling, colors, and channel over unsaved form state", () => {
    const saved = makeDeck();
    const unsavedSettings = { ...DEFAULT_SETTINGS, theme: "dark-tech" as const, corner: "very-rounded" as const, card: "shadow" as const, padding: "small" as const, icons: false, logoOn: false };
    const result = previewState(saved, unsavedSettings, THEME_PALETTES["dark-tech"], "instagram", "Stale angle", "Stale topic");
    expect(result.isSample).toBe(false);
    expect(result.slides).toBe(saved.slides);
    expect(result.channel).toBe("linkedin");
    expect(result.palette).toBe(saved.colors);
    expect(result.settings).toEqual({
      ...unsavedSettings,
      theme: "warm-paper",
      corner: "square",
      card: "outlined",
      padding: "large",
      icons: true,
      logoOn: true,
    });
  });
});
