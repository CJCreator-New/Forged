import { describe, expect, it } from "vitest";
import { readinessSummary, readinessTiles, themeLabel } from "./readiness-model";

const theme = (currentValue: unknown) => [{ key: "theme", defaultValue: "clean-light", currentValue }];
const byId = (tiles: ReturnType<typeof readinessTiles>) => Object.fromEntries(tiles.map((t) => [t.id, t]));

describe("themeLabel", () => {
  it("turns a theme key into sentence case", () => {
    expect(themeLabel("warm-paper")).toBe("Warm paper");
    expect(themeLabel("dark-tech")).toBe("Dark tech");
    expect(themeLabel("midnight_blueprint-high-contrast")).toBe("Midnight blueprint high contrast");
    expect(themeLabel("  mono  ")).toBe("Mono");
  });
  it("falls back to the default theme for anything that is not a name", () => {
    for (const raw of [undefined, null, 3, {}, "", "   ", "--"]) expect(themeLabel(raw)).toBe("Clean light");
  });
});

describe("readinessTiles", () => {
  it("always returns voice, weeks and theme in that order", () => {
    const tiles = readinessTiles({ voiceReady: null, weeks: null, features: null });
    expect(tiles.map((t) => t.id)).toEqual(["voice", "weeks", "theme"]);
    expect(tiles.map((t) => t.label)).toEqual(["Voice guide", "Saved weeks", "Carousel theme"]);
  });

  it("reads a ready studio", () => {
    const t = byId(readinessTiles({ voiceReady: true, weeks: ["2026-W49", "2026-W48", "2026-W47"], features: theme("warm-paper") }));
    expect(t.voice).toMatchObject({ value: "Loaded", tone: "ok", action: { href: "/voice", label: "View voice guide" } });
    expect(t.weeks).toMatchObject({ value: "3", numeric: true, tone: "ok", note: "Latest is 2026-W49.", action: { href: "/week", label: "Open Week" } });
    expect(t.theme).toMatchObject({ value: "Warm paper", tone: "ok", action: { href: "/settings", label: "Change theme" } });
  });

  it("gives an empty studio its next step", () => {
    const t = byId(readinessTiles({ voiceReady: false, weeks: [], features: theme("clean-light") }));
    expect(t.voice).toMatchObject({ value: "Not set", tone: "attention", action: { href: "/voice", label: "Add writing samples" } });
    expect(t.weeks).toMatchObject({ value: "0", numeric: true, tone: "idle", action: { href: "/week", label: "Plan a week" } });
  });

  it("says Unavailable for each status that did not load and links to its screen", () => {
    const tiles = readinessTiles({ voiceReady: null, weeks: null, features: null });
    expect(tiles.map((t) => [t.value, t.tone, t.numeric])).toEqual([
      ["Unavailable", "down", false],
      ["Unavailable", "down", false],
      ["Unavailable", "down", false],
    ]);
    expect(tiles.map((t) => t.action)).toEqual([
      { href: "/voice", label: "Open Voice" },
      { href: "/week", label: "Open Week" },
      { href: "/settings", label: "Open Settings" },
    ]);
  });

  it("keeps the default theme when settings load without a theme", () => {
    expect(byId(readinessTiles({ voiceReady: true, weeks: [], features: [] })).theme).toMatchObject({ value: "Clean light", tone: "ok" });
    expect(byId(readinessTiles({ voiceReady: true, weeks: [], features: theme(42) })).theme.value).toBe("Clean light");
  });

  it("counts weeks whose names are not strings without naming a latest one", () => {
    const t = byId(readinessTiles({ voiceReady: true, weeks: [{ id: 1 }, { id: 2 }], features: [] }));
    expect(t.weeks).toMatchObject({ value: "2", note: "Seven days of posts each." });
  });

  it("every note fits the two lines a narrow tile reserves", () => {
    const states = [
      { voiceReady: true, weeks: ["2026-W49"], features: theme("warm-paper") },
      { voiceReady: false, weeks: [], features: [] },
      { voiceReady: null, weeks: null, features: null },
    ];
    for (const s of states) for (const t of readinessTiles(s)) expect(t.note.length, t.note).toBeLessThanOrEqual(45);
  });
});

describe("readinessSummary", () => {
  it("reads each tile as label and value", () => {
    const tiles = readinessTiles({ voiceReady: true, weeks: ["2026-W50"], features: theme("dark-tech") });
    expect(readinessSummary(tiles)).toBe("Voice guide: Loaded. Saved weeks: 1. Carousel theme: Dark tech.");
  });
});
