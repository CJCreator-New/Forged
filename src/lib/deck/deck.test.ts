import { describe, expect, it } from "vitest";
import {
  CARDS,
  CORNERS,
  PADDINGS,
  THEME_NAMES,
  getTheme,
  parseDeckJson,
  resolveColors,
  styleTokens,
  validateDeck,
} from "./index";

function makeDeck(count = 7): Record<string, unknown> {
  const slides = Array.from({ length: count }, (_, i) => ({
    type: i === 0 ? "cover" : i === count - 1 ? "cta" : "point",
    title: `Slide ${i + 1}`,
    body: "Line one\nLine two",
    icon: null,
  }));
  return {
    deck_id: "2026-11-25-test-01",
    channel: "instagram",
    size: { w: 1080, h: 1350 },
    theme: "dark-tech",
    colors: { bg: "#0b1220", text: "#f5f7fa", accent: "#4fd1c5", muted: "#8a94a6" },
    styling: { corner: "rounded", card: "flat", padding: "medium" },
    icons_on: false,
    logo_on: false,
    slides,
  };
}

function errorsOf(input: unknown): string[] {
  const r = validateDeck(input);
  expect(r.ok).toBe(false);
  return r.ok ? [] : r.errors;
}

describe("deck validation", () => {
  it("accepts a valid 7-slide deck", () => {
    expect(validateDeck(makeDeck(7)).ok).toBe(true);
  });
  it("applies defaults when optional fields are missing", () => {
    const d = makeDeck();
    delete d.theme;
    delete d.styling;
    delete d.icons_on;
    delete d.logo_on;
    const r = validateDeck(d);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.deck.theme).toBe("clean-light");
      expect(r.deck.styling).toEqual({ corner: "rounded", card: "flat", padding: "medium" });
      expect(r.deck.icons_on).toBe(false);
      expect(r.deck.logo_on).toBe(false);
    }
  });
  it("rejects 6 slides", () => {
    expect(errorsOf(makeDeck(6)).join(" ")).toMatch(/at least 7/);
  });
  it("rejects 11 slides", () => {
    expect(errorsOf(makeDeck(11)).join(" ")).toMatch(/at most 10/);
  });
  it("rejects a first slide that is not a cover", () => {
    const d = makeDeck();
    (d.slides as { type: string }[])[0].type = "point";
    expect(errorsOf(d).join(" ")).toMatch(/first slide must be a cover/);
  });
  it("rejects a last slide that is not a cta", () => {
    const d = makeDeck();
    (d.slides as { type: string }[])[6].type = "point";
    expect(errorsOf(d).join(" ")).toMatch(/last slide must be a cta/);
  });
  it("rejects a 61 character title", () => {
    const d = makeDeck();
    (d.slides as { title: string }[])[2].title = "a".repeat(61);
    expect(errorsOf(d).join(" ")).toMatch(/Slide 3 title/);
  });
  it("accepts a 60 character title", () => {
    const d = makeDeck();
    (d.slides as { title: string }[])[2].title = "a".repeat(60);
    expect(validateDeck(d).ok).toBe(true);
  });
  it("rejects a 4 line body", () => {
    const d = makeDeck();
    (d.slides as { body: string }[])[1].body = "a\nb\nc\nd";
    expect(errorsOf(d).join(" ")).toMatch(/at most 3 lines/);
  });
  it("rejects a bad hex colour", () => {
    const d = makeDeck();
    d.colors = { bg: "red", text: "#f5f7fa", accent: "#4fd1c5", muted: "#8a94a6" };
    expect(errorsOf(d).join(" ")).toMatch(/hex colour/);
  });
  it("rejects an unknown theme", () => {
    const d = makeDeck();
    d.theme = "neon";
    expect(errorsOf(d).join(" ")).toMatch(/theme must be one of/);
  });
  it("rejects a wrong size for the channel", () => {
    const d = makeDeck();
    d.size = { w: 1080, h: 1080 };
    expect(errorsOf(d).join(" ")).toMatch(/1080 x 1350/);
  });
});

describe("parseDeckJson", () => {
  it("strips json code fences", () => {
    const text = "```json\n" + JSON.stringify(makeDeck()) + "\n```";
    expect(parseDeckJson(text).ok).toBe(true);
  });
  it("accepts bare JSON", () => {
    expect(parseDeckJson(JSON.stringify(makeDeck())).ok).toBe(true);
  });
  it("rejects non-JSON with a plain message", () => {
    const r = parseDeckJson("Sure, here is your deck!");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch(/not valid JSON/);
  });
});

describe("themes", () => {
  it("clean-light has exact tokens", () => {
    expect(getTheme("clean-light")).toEqual({ bg: "#ffffff", text: "#111111", accent: "#2563eb", muted: "#6b7280" });
  });
  it("dark-tech has exact tokens", () => {
    expect(getTheme("dark-tech")).toEqual({ bg: "#0b1220", text: "#f5f7fa", accent: "#4fd1c5", muted: "#8a94a6" });
  });
  it("warm-paper has exact tokens", () => {
    expect(getTheme("warm-paper")).toEqual({ bg: "#f7f1e3", text: "#2b2118", accent: "#c2410c", muted: "#7c6f5e" });
  });
  it("getTheme returns a copy", () => {
    getTheme("clean-light").bg = "#000000";
    expect(getTheme("clean-light").bg).toBe("#ffffff");
  });
  it("overrides change only the given token", () => {
    const base = getTheme("dark-tech");
    const out = resolveColors("dark-tech", { accent: "#ff0000" });
    expect(out).toEqual({ ...base, accent: "#ff0000" });
  });
  it("rejects an invalid override", () => {
    expect(() => resolveColors("dark-tech", { bg: "blue" })).toThrow(/hex/);
  });
  it("lists three themes", () => {
    expect(THEME_NAMES).toHaveLength(3);
  });
});

describe("styleTokens", () => {
  const radius = { square: 0, rounded: 12, "very-rounded": 24 } as const;
  const padding = { small: 48, medium: 72, large: 96 } as const;
  for (const corner of CORNERS) {
    for (const card of CARDS) {
      for (const pad of PADDINGS) {
        it(`${corner} / ${card} / ${pad}`, () => {
          const t = styleTokens({ corner, card, padding: pad });
          expect(t.radiusPx).toBe(radius[corner]);
          expect(t.radius).toBe(`${radius[corner]}px`);
          expect(t.paddingPx).toBe(padding[pad]);
          expect(t.padding).toBe(`${padding[pad]}px`);
          expect(t.border).toBe(card === "outlined" ? "2px solid currentColor" : "none");
          expect(t.boxShadow === "none").toBe(card !== "shadow");
        });
      }
    }
  }
});
