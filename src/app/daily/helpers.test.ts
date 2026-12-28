import { describe, expect, it } from "vitest";
import {
  buildCarouselHref,
  checksSummary,
  clip,
  computeLineDiff,
  countLabel,
  extractIdeaSlug,
  normalizeDraftResults,
  noteText,
  sourceLinks,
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

  it("turns source urls into safe, de-duplicated links", () => {
    expect(
      sourceLinks([
        "https://www.example.com/a?b=1",
        "https://www.example.com/a?b=1",
        "http://news.example.org/x",
        "javascript:alert(1)",
        "not a url",
        "ftp://files.example.com/x",
      ]),
    ).toEqual([
      { href: "https://www.example.com/a?b=1", label: "example.com" },
      { href: "http://news.example.org/x", label: "news.example.org" },
    ]);
    expect(sourceLinks([])).toEqual([]);
    expect(sourceLinks(undefined)).toEqual([]);
  });

  it("counts with the right singular and plural", () => {
    expect(countLabel(1, "angle", "angles")).toBe("1 angle");
    expect(countLabel(0, "angle", "angles")).toBe("0 angles");
    expect(checksSummary(0, 1)).toBe("0 blocking issues · 1 warning");
    expect(checksSummary(1, 2)).toBe("1 blocking issue · 2 warnings");
  });

  it("clips long text to one short line", () => {
    expect(clip("Ops automation", 90)).toBe("Ops automation");
    expect(clip("  spaced\n\nout   topic ", 90)).toBe("spaced out topic");
    expect(clip("abcdefghij", 10)).toBe("abcdefghij");
    expect(clip("abcdefghijk", 10)).toBe("abcdefghi…");
    expect(clip("abcd efgh ijkl", 6)).toBe("abcd…");
    expect(clip("", 10)).toBe("");
  });

  it("explains draft notes in plain words", () => {
    expect(noteText("error: model failed")).toBe("This channel failed. Nothing was saved for it.");
    expect(noteText("length_miss")).toBe("The draft is outside the target length.");
    expect(noteText("something_else")).toBe("something_else");
  });
});
