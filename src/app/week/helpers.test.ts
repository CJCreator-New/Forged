import { describe, expect, it, vi } from "vitest";
import {
  buildPerfPostPayload,
  editRatingToNumber,
  getCurrentIsoWeek,
  getWeekDates,
  isValidIsoWeek,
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
    expect(isValidIsoWeek("2026-W53")).toBe(true);
    expect(isValidIsoWeek("2025-W53")).toBe(false);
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
  });

  it("falls back to the local calendar date, not the UTC one, when the date is missing", () => {
    const tz = process.env.TZ;
    process.env.TZ = "Asia/Kolkata";
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-25T20:00:00Z"));
    try {
      expect(buildPerfPostPayload({ date: "", platform: "linkedin" })).toEqual({
        post_id: "2026-11-26-linkedin",
        date: "2026-11-26",
        platform: "linkedin",
      });
    } finally {
      vi.useRealTimers();
      if (tz === undefined) delete process.env.TZ;
      else process.env.TZ = tz;
    }
  });
});
