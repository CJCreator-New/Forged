import { describe, expect, it } from "vitest";
import {
  buildPerfPostPayload,
  editRatingToNumber,
  getCurrentIsoWeek,
  getWeekDates,
  isValidIsoWeek,
  normalizePerfResponse,
  parseLintIssues,
  ratingToEditRating,
  shiftIsoWeek,
} from "./helpers";

describe("week/helpers", () => {
  it("computes current ISO week across year boundaries", () => {
    expect(getCurrentIsoWeek(new Date(Date.UTC(2026, 0, 1)))).toBe("2026-W01");
    expect(getCurrentIsoWeek(new Date(Date.UTC(2025, 0, 1)))).toBe("2025-W01");
    expect(getCurrentIsoWeek(new Date(Date.UTC(2026, 10, 24)))).toBe("2026-W48");
  });

  it("validates ISO weeks including week 53", () => {
    expect(isValidIsoWeek("2026-W48")).toBe(true);
    expect(isValidIsoWeek("2026-W53")).toBe(true); // 2026 has 53 ISO weeks
    expect(isValidIsoWeek("2025-W53")).toBe(false); // 2025 has 52 ISO weeks
    expect(isValidIsoWeek("2026-W00")).toBe(false);
    expect(isValidIsoWeek("2026-W54")).toBe(false);
    expect(isValidIsoWeek("bad")).toBe(false);
  });

  it("shifts ISO weeks forward and backward across years", () => {
    expect(shiftIsoWeek("2026-W01", -1)).toBe("2025-W52");
    expect(shiftIsoWeek("2026-W53", 1)).toBe("2027-W01");
    expect(shiftIsoWeek("2026-W48", 1)).toBe("2026-W49");
  });

  it("returns 7 Monday-to-Sunday dates for a valid week and [] for invalid", () => {
    const dates = getWeekDates("2026-W48");
    expect(dates).toHaveLength(7);
    expect(dates[0]).toBe("2026-11-23");
    expect(dates[6]).toBe("2026-11-29");
    expect(getWeekDates("invalid")).toEqual([]);
  });

  it("maps 1-5 ratings to EDIT_RATINGS and back", () => {
    expect(ratingToEditRating(5)).toBe("as-is");
    expect(ratingToEditRating(4)).toBe("as-is");
    expect(ratingToEditRating(3)).toBe("light");
    expect(ratingToEditRating(2)).toBe("rewrite");
    expect(ratingToEditRating(1)).toBe("rewrite");

    expect(editRatingToNumber("as-is")).toBe(5);
    expect(editRatingToNumber("light")).toBe(3);
    expect(editRatingToNumber("rewrite")).toBe(1);
    expect(editRatingToNumber(4)).toBe(4);
    expect(editRatingToNumber(null)).toBe("");
  });

  it("parses lint issues from strings or objects", () => {
    expect(parseLintIssues(["H1: No emojis", { id: "S2", message: "Hook too long" }, ""])).toEqual([
      "H1: No emojis",
      "S2: Hook too long",
    ]);
    expect(parseLintIssues(null)).toEqual([]);
  });

  it("normalizes /api/perf responses defensively", () => {
    expect(normalizePerfResponse(null)).toBeNull();
    expect(normalizePerfResponse([])).toBeNull();
    expect(normalizePerfResponse({ ok: true, entries: [] })).toBeNull();

    const parsed = normalizePerfResponse({
      active: true,
      loggedCount: 22,
      threshold: 20,
      entries: [],
      ranked: [
        {
          topic: "AI",
          format: "carousel",
          count: 4,
          avgReach: 1200,
          reason: "your last 4 AI carousels averaged 1,200 reach.",
        },
      ],
      enabled: true,
    });

    expect(parsed).toEqual({
      active: true,
      loggedCount: 22,
      threshold: 20,
      entries: [],
      ranked: [
        {
          topic: "AI",
          format: "carousel",
          count: 4,
          avgReach: 1200,
          avgEditRating: undefined,
          reason: "your last 4 AI carousels averaged 1,200 reach.",
        },
      ],
      enabled: true,
    });
  });

  it("builds strict POST /api/perf payloads for both post-selected and manual entries", () => {
    const manual = buildPerfPostPayload({
      date: "2026-11-28",
      platform: "linkedin",
      topic: "AI Ops",
      format: "carousel",
      reach: "1200",
      followers: "540",
    });
    expect(manual).toEqual({
      post_id: "2026-11-28-linkedin",
      date: "2026-11-28",
      platform: "linkedin",
      topic: "AI Ops",
      format: "carousel",
      reach: 1200,
      followers: 540,
    });
    expect("likes" in manual).toBe(false);
    expect("comments" in manual).toBe(false);
    expect("shares" in manual).toBe(false);
  });
});
