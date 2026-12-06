import { describe, expect, it } from "vitest";
import {
  activeRanking,
  issueLabel,
  parseIssues,
  parseLint,
  parsePerf,
  platformLabel,
  PLATFORM_LABELS,
  reasonsOrError,
} from "./parsers";

const perf = (over: Record<string, unknown> = {}) => ({
  active: true,
  enabled: true,
  loggedCount: 24,
  threshold: 20,
  entries: [],
  ranked: [{ topic: "AI", format: "carousel", count: 4, avgReach: 1200, reason: "Your last 4 AI carousels averaged 1,200 reach." }],
  ...over,
});

describe("client parsers", () => {
  it("parses lint issues from strings and objects, skipping empties", () => {
    expect(parseIssues(["H1: No emojis", { id: "S2", message: "Hook too long" }, "plain warning", "", { message: "  " }, 5])).toEqual([
      { id: "H1", message: "No emojis" },
      { id: "S2", message: "Hook too long" },
      { id: "", message: "plain warning" },
    ]);
    expect(parseIssues(null)).toEqual([]);
  });

  it("labels issues with their id when present", () => {
    expect(parseIssues(["H1: No emojis", { message: "Bare" }, "plain"]).map(issueLabel)).toEqual(["H1: No emojis", "Bare", "plain"]);
  });

  it("parses a lint payload and derives passed from hard fails", () => {
    expect(parseLint(null)).toBeNull();
    expect(parseLint({ hard: ["H3: Bait."], soft: [] })).toEqual({ hard: [{ id: "H3", message: "Bait." }], soft: [], passed: false });
    expect(parseLint({ hard: [], soft: [], passed: true })).toEqual({ hard: [], soft: [], passed: true });
  });

  it("parses /api/perf and rejects malformed responses", () => {
    expect(parsePerf(null)).toBeNull();
    expect(parsePerf([])).toBeNull();
    expect(parsePerf({ ok: true, entries: [] })).toBeNull();
    expect(parsePerf({ active: true, loggedCount: 3 })).toBeNull();
    expect(parsePerf(perf({ threshold: 30, enabled: undefined }))).toEqual({
      active: true,
      enabled: true,
      loggedCount: 24,
      threshold: 30,
      entries: [],
      ranked: [{ topic: "AI", format: "carousel", count: 4, avgReach: 1200, reason: "Your last 4 AI carousels averaged 1,200 reach." }],
    });
  });

  it("fills ranked defaults and builds a reason when none is given", () => {
    const parsed = parsePerf(perf({ ranked: [{ count: 3, avgReach: 640.4, avgEditRating: 2 }, null] }));
    expect(parsed?.ranked).toEqual([{ topic: "General", format: "text", count: 3, avgReach: 640.4, avgEditRating: 2, reason: "3 General text posts averaged 640 reach." }]);
  });

  it("shows the ranking only when active, enabled, at the API threshold and non-empty", () => {
    const at = (over: Record<string, unknown>) => activeRanking(parsePerf(perf(over)));
    expect(activeRanking(null)).toBeNull();
    expect(at({})?.loggedCount).toBe(24);
    expect(at({ active: false })).toBeNull();
    expect(at({ enabled: false })).toBeNull();
    expect(at({ ranked: [] })).toBeNull();
    expect(at({ threshold: 25 })).toBeNull();
    expect(at({ loggedCount: 5, threshold: 5 })?.loggedCount).toBe(5);
  });

  it("prefers non-empty reasons, then the error, then the fallback", () => {
    expect(reasonsOrError({ error: "Export blocked.", reasons: ["Hard lint failed.", "", "Not reviewed."] }, "x")).toBe("Hard lint failed. Not reviewed.");
    expect(reasonsOrError({ error: "Post not found." }, "x")).toBe("Post not found.");
    expect(reasonsOrError({ error: " ", reasons: [] }, "Could not export.")).toBe("Could not export.");
    expect(reasonsOrError(null, "fallback")).toBe("fallback");
  });

  it("labels platforms and passes unknown ones through", () => {
    expect(Object.keys(PLATFORM_LABELS)).toEqual(["linkedin", "instagram", "facebook"]);
    expect(platformLabel("linkedin")).toBe("LinkedIn");
    expect(platformLabel("threads")).toBe("threads");
    expect(platformLabel("toString")).toBe("toString");
  });
});
