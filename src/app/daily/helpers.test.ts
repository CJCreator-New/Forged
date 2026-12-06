import { describe, expect, it } from "vitest";
import {
  buildCarouselHref,
  computeLineDiff,
  extractIdeaSlug,
  normalizeDraftResults,
  type DraftResult,
} from "./helpers";

describe("daily UI helpers", () => {
  it("extracts slug from ideas path", () => {
    expect(extractIdeaSlug("ideas/2026-11-28-ai-agents-in-hr.md")).toBe("ai-agents-in-hr");
    expect(extractIdeaSlug("content/ideas/2026-11-28-remote-work.md")).toBe("remote-work");
    expect(extractIdeaSlug("plain-slug")).toBe("plain-slug");
  });

  it("builds carousel handoff href with date, topic, angle, format", () => {
    const href = buildCarouselHref({
      date: "2026-11-28",
      topic: "AI hiring",
      angle: "Why checklists fail",
    });
    expect(href.startsWith("/carousel?")).toBe(true);
    const url = new URL(href, "http://127.0.0.1:3000");
    expect(url.searchParams.get("date")).toBe("2026-11-28");
    expect(url.searchParams.get("topic")).toBe("AI hiring");
    expect(url.searchParams.get("angle")).toBe("Why checklists fail");
    expect(url.searchParams.get("format")).toBe("carousel");
  });

  it("normalizes draft results from /api/pick or /api/draft shapes", () => {
    const sample = [{ platform: "linkedin", path: "daily/2026-11-28/linkedin.md" }] as unknown as DraftResult[];
    expect(normalizeDraftResults({ draftResults: sample })).toEqual(sample);
    expect(normalizeDraftResults({ draftResults: { results: sample } })).toEqual(sample);
    expect(normalizeDraftResults({ results: sample })).toEqual(sample);
    expect(normalizeDraftResults({})).toBeNull();
  });

  it("computes line-by-line diff", () => {
    const diff = computeLineDiff("Line one\nOld line\nLine three", "Line one\nNew line\nLine three");
    expect(diff).toEqual([
      { type: "same", text: "Line one" },
      { type: "removed", text: "Old line" },
      { type: "added", text: "New line" },
      { type: "same", text: "Line three" },
    ]);
  });
});
