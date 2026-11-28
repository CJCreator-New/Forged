import { describe, expect, it } from "vitest";
import {
  buildCarouselHref,
  computeLineDiff,
  extractIdeaSlug,
  formatExportError,
  normalizeDraftResults,
  parsePerfInsights,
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
    const sample = [{ platform: "linkedin", path: "daily/2026-11-28/linkedin.md" }];
    expect(normalizeDraftResults({ draftResults: sample })).toEqual(sample);
    expect(normalizeDraftResults({ draftResults: { results: sample } })).toEqual(sample);
    expect(normalizeDraftResults({ results: sample })).toEqual(sample);
    expect(normalizeDraftResults({ ok: true })).toBeNull();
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

  it("parses perf insights only when active and >= threshold with ranked items", () => {
    expect(parsePerfInsights(null)).toBeNull();
    expect(parsePerfInsights({ active: false, loggedCount: 10, threshold: 20, ranked: [] })).toBeNull();
    expect(
      parsePerfInsights({
        active: true,
        loggedCount: 19,
        threshold: 20,
        ranked: [{ topic: "AI", format: "carousel", reason: "High saves" }],
      }),
    ).toBeNull();
    expect(
      parsePerfInsights({
        active: true,
        loggedCount: 22,
        threshold: 20,
        ranked: [],
      }),
    ).toBeNull();

    const parsed = parsePerfInsights({
      active: true,
      loggedCount: 24,
      threshold: 20,
      enabled: true,
      ranked: [
        {
          topic: "AI workflows",
          format: "carousel",
          count: 4,
          avgReach: 1420,
          avgEditRating: 2.5,
          reason: "Your last 4 AI workflows carousel posts averaged 1,420 reach (avg edit rating 2.5/3).",
        },
        { angle: "Founder mistakes", format: "story", reasons: ["Strong comments", "Low edits"] },
      ],
    });
    expect(parsed).toEqual({
      active: true,
      loggedCount: 24,
      threshold: 20,
      ranked: [
        {
          topic: "AI workflows",
          format: "carousel",
          count: 4,
          avgReach: 1420,
          avgEditRating: 2.5,
          reason: "Your last 4 AI workflows carousel posts averaged 1,420 reach (avg edit rating 2.5/3).",
        },
        {
          topic: "Founder mistakes",
          angle: "Founder mistakes",
          format: "story",
          reason: "Strong comments; Low edits",
        },
      ],
    });
  });

  it("formats export validation errors from reasons or fallback error", () => {
    expect(
      formatExportError({
        error: "Export blocked.",
        reasons: ["Hard lint failed: BANNED_PHRASE.", "Post must be marked as reviewed before export."],
      }),
    ).toBe("Hard lint failed: BANNED_PHRASE. Post must be marked as reviewed before export.");
    expect(formatExportError({ error: "Post not found." })).toBe("Post not found.");
    expect(formatExportError({})).toBe("Could not export the post.");
  });
});
