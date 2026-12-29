import { describe, expect, it, vi } from "vitest";
import type { WeekDayPostEntry } from "../../lib/schemas/week";
import {
  blockingIssues,
  buildPerfPostPayload,
  cellState,
  countPosts,
  dayLabels,
  defaultDay,
  editRatingToNumber,
  firstLine,
  formatWeekRange,
  getCurrentIsoWeek,
  getWeekDates,
  groupByDate,
  hardIssues,
  isReachDirty,
  isStaleWeekReply,
  isValidIsoWeek,
  loggedValue,
  plural,
  ratingToEditRating,
  reachValue,
  readStatus,
  shiftIsoWeek,
  softIssues,
  weekGenerateMessage,
} from "./helpers";

function entry(data: Record<string, unknown> = {}, body = "Hook line.\n\nSecond paragraph."): WeekDayPostEntry {
  return { platform: "linkedin", path: "weeks/2026-W48/days/2026-11-23/linkedin.md", data: data as WeekDayPostEntry["data"], body };
}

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

  it("preserves numeric 1-5 ratings and converts legacy EDIT_RATINGS when reading", () => {
    expect(ratingToEditRating(5)).toBe(5);
    expect(ratingToEditRating(4)).toBe(4);
    expect(ratingToEditRating(3)).toBe(3);
    expect(ratingToEditRating(2)).toBe(2);
    expect(ratingToEditRating(1)).toBe(1);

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

  it("serializes cleared reach and followers as null instead of omitting, 0, or NaN", () => {
    const cleared = buildPerfPostPayload({
      postId: "2026-11-28-linkedin",
      date: "2026-11-28",
      platform: "linkedin",
      reach: "",
      followers: "   ",
    });
    expect(cleared).toEqual({
      post_id: "2026-11-28-linkedin",
      date: "2026-11-28",
      platform: "linkedin",
      reach: null,
      followers: null,
    });
  });

  it("omits unprovided, negative, and non-numeric reach and followers", () => {
    const omitted = buildPerfPostPayload({
      postId: "2026-11-28-linkedin",
      date: "2026-11-28",
      platform: "linkedin",
      reach: undefined,
      followers: "not-a-number",
    });
    expect(omitted).toEqual({
      post_id: "2026-11-28-linkedin",
      date: "2026-11-28",
      platform: "linkedin",
    });
    expect(
      buildPerfPostPayload({
        postId: "2026-11-28-linkedin",
        date: "2026-11-28",
        platform: "linkedin",
        reach: "-5",
        followers: "0",
      }),
    ).toEqual({
      post_id: "2026-11-28-linkedin",
      date: "2026-11-28",
      platform: "linkedin",
      followers: 0,
    });
  });

  it("treats replies with a mismatched week or superseded token as stale", () => {
    expect(isStaleWeekReply("2026-W48", "2026-W48", 3, 3)).toBe(false);
    expect(isStaleWeekReply("2026-W48", "2026-W49", 3, 3)).toBe(true);
    expect(isStaleWeekReply("2026-W48", "2026-W48", 2, 3)).toBe(true);
    expect(isStaleWeekReply("2026-W48", "2026-W49", 2, 3)).toBe(true);
  });
});

describe("week/helpers: schedule overview", () => {
  it("labels a date in UTC so the weekday never drifts with the local zone", () => {
    expect(dayLabels("2026-11-23")).toEqual({ short: "Mon", long: "Monday", day: "23", month: "Nov", monthDay: "Nov 23" });
    expect(dayLabels("2026-12-01")).toEqual({ short: "Tue", long: "Tuesday", day: "1", month: "Dec", monthDay: "Dec 1" });
    expect(dayLabels("not-a-date")).toEqual({ short: "not-a-date", long: "not-a-date", day: "", month: "", monthDay: "" });
  });

  it("formats the Monday-to-Sunday range of a week, and nothing for an invalid week", () => {
    expect(formatWeekRange("2026-W48")).toBe("Nov 23 to Nov 29, 2026");
    expect(formatWeekRange("2026-W49")).toBe("Nov 30 to Dec 6, 2026");
    expect(formatWeekRange("2026-W53")).toBe("Dec 28 to Jan 3, 2027");
    expect(formatWeekRange("bad")).toBe("");
  });

  it("picks today when it is in the week, else the first day with posts, else Monday", () => {
    const dates = getWeekDates("2026-W48");
    expect(defaultDay(dates, "2026-11-25", [])).toBe("2026-11-25");
    expect(defaultDay(dates, "2026-12-25", ["2026-11-26", "2026-11-24"])).toBe("2026-11-24");
    expect(defaultDay(dates, "2026-12-25", [])).toBe("2026-11-23");
    expect(defaultDay([], "2026-11-25", [])).toBe("");
  });

  it("reads an unknown or missing status as draft", () => {
    expect(readStatus({ status: "reviewed" })).toBe("reviewed");
    expect(readStatus({ status: "rendered" })).toBe("rendered");
    expect(readStatus({ status: "exported" })).toBe("exported");
    expect(readStatus({ status: "weird-value" })).toBe("draft");
    expect(readStatus({})).toBe("draft");
  });

  it("takes the first non-blank line of a post as its preview", () => {
    expect(firstLine("\n\n  Hook line.  \nSecond line.")).toBe("Hook line.");
    expect(firstLine("   \n\t\n")).toBe("");
    expect(firstLine("")).toBe("");
  });

  it("reads hard and soft lint issues from strings and objects, tolerating a missing lint", () => {
    const post = entry({ lint: { hard: [{ id: "H2", message: "Em dash found." }, "H1: Emoji found."], soft: ["S1: AI-tell word"] } });
    expect(hardIssues(post)).toEqual([
      { id: "H2", message: "Em dash found." },
      { id: "H1", message: "Emoji found." },
    ]);
    expect(softIssues(post)).toEqual([{ id: "S1", message: "AI-tell word" }]);
    expect(hardIssues(entry())).toEqual([]);
    expect(softIssues(entry({ lint: "broken" }))).toEqual([]);
  });

  it("shows a health claim the saved checks missed, so the override can be offered before export", () => {
    const saved = { ...entry({ lint: { hard: [], soft: [] } }), body: "This tea cures PCOS." };
    expect(hardIssues(saved).map((issue) => issue.id)).toEqual(["H4"]);
    expect(cellState(saved)).toBe("blocked");
    expect(cellState({ ...saved, data: { ...saved.data, health_claim_override: true } })).toBe("draft");
  });

  it("derives one overview state per slot, with blocking issues winning over status", () => {
    expect(cellState(null)).toBe("empty");
    expect(cellState(entry())).toBe("draft");
    expect(cellState(entry({ review_required: true }))).toBe("needs-review");
    expect(cellState(entry({ status: "reviewed", review_required: true }))).toBe("reviewed");
    expect(cellState(entry({ status: "rendered" }))).toBe("rendered");
    expect(cellState(entry({ status: "exported" }))).toBe("exported");
    expect(cellState(entry({ status: "exported", lint: { hard: ["H1: Emoji found."], soft: [] } }))).toBe("blocked");
    expect(cellState(entry({ lint: { hard: ["H4: Medical claim."], soft: [] } }))).toBe("blocked");
    expect(cellState(entry({ health_claim_override: true, lint: { hard: ["H4: Medical claim."], soft: [] } }))).toBe("draft");
    expect(cellState(entry({ health_claim_override: true, lint: { hard: ["H4: Medical claim.", "H2: Em dash."], soft: [] } }))).toBe("blocked");
    expect(blockingIssues(entry({ health_claim_override: true, lint: { hard: ["H4: Medical claim."], soft: [] } }))).toEqual([]);
    expect(cellState(entry({ lint: { hard: [], soft: ["S1: AI-tell word"] } }))).toBe("draft");
  });

  it("counts posts, treating every status past draft as reviewed and skipping empty slots", () => {
    expect(countPosts([])).toEqual({ total: 0, reviewed: 0, exported: 0, blocked: 0 });
    expect(
      countPosts([
        null,
        entry(),
        entry({ status: "reviewed" }),
        entry({ status: "rendered" }),
        entry({ status: "exported" }),
        entry({ status: "exported", lint: { hard: ["H1: Emoji found."], soft: [] } }),
        entry({ lint: { hard: ["H1: Emoji found."], soft: [] } }),
      ]),
    ).toEqual({ total: 6, reviewed: 4, exported: 2, blocked: 2 });
  });

  it("pluralises a count with a regular or a given plural", () => {
    expect(plural(1, "post")).toBe("1 post");
    expect(plural(0, "post")).toBe("0 posts");
    expect(plural(21, "post")).toBe("21 posts");
    expect(plural(2, "entry", "entries")).toBe("2 entries");
  });
});

describe("week/helpers: reach table", () => {
  const logged = { post_id: "2026-11-23-linkedin", reach: 900, followers: 0 };

  it("shows a logged number as text and anything else as blank", () => {
    expect(loggedValue(logged, "reach")).toBe("900");
    expect(loggedValue(logged, "followers")).toBe("0");
    expect(loggedValue({ reach: Number.NaN }, "reach")).toBe("");
    expect(loggedValue({}, "reach")).toBe("");
    expect(loggedValue(undefined, "followers")).toBe("");
  });

  it("prefers what is being typed over the logged value, including an emptied field", () => {
    expect(reachValue(undefined, logged, "reach")).toBe("900");
    expect(reachValue({ reach: "1200" }, logged, "reach")).toBe("1200");
    expect(reachValue({ reach: "" }, logged, "reach")).toBe("");
    expect(reachValue({ reach: "1200" }, logged, "followers")).toBe("0");
    expect(reachValue({}, undefined, "reach")).toBe("");
  });

  it("marks a row dirty only when a typed value differs from the logged one", () => {
    expect(isReachDirty(undefined, logged)).toBe(false);
    expect(isReachDirty({}, logged)).toBe(false);
    expect(isReachDirty({ reach: "900" }, logged)).toBe(false);
    expect(isReachDirty({ reach: " 900 " }, logged)).toBe(false);
    expect(isReachDirty({ reach: "901" }, logged)).toBe(true);
    expect(isReachDirty({ reach: "900", followers: "12" }, logged)).toBe(true);
    expect(isReachDirty({ reach: "" }, logged)).toBe(true);
    expect(isReachDirty({ reach: "" }, undefined)).toBe(false);
    expect(isReachDirty({ followers: "5" }, undefined)).toBe(true);
  });

  it("groups rows by date in first-seen order, keeping row order inside a day", () => {
    const rows = [
      { date: "2026-11-24", id: "a" },
      { date: "2026-11-23", id: "b" },
      { date: "2026-11-24", id: "c" },
    ];
    expect(groupByDate(rows)).toEqual([
      { date: "2026-11-24", rows: [rows[0], rows[2]] },
      { date: "2026-11-23", rows: [rows[1]] },
    ]);
    expect(groupByDate([])).toEqual([]);
  });
});

describe("week/helpers: weekGenerateMessage", () => {
  it("reports total failure instead of claiming 21 posts generated", () => {
    const out = weekGenerateMessage("posts", {
      total: 21,
      succeeded: 0,
      failed: 21,
      skipped: 0,
      failures: [{ date: "2026-11-23", platform: "linkedin", error: "provider down" }],
    });
    expect(out.error).toBe(true);
    expect(out.message).toContain("No posts were generated. Failed 21 of 21");
    expect(out.message).toContain("2026-11-23 linkedin");
    expect(out.message).not.toContain("21 posts generated");
  });

  it("reports partial failure with succeeded and failed counts", () => {
    const out = weekGenerateMessage("all", {
      total: 21,
      succeeded: 19,
      failed: 2,
      skipped: 0,
      failures: [
        { date: "2026-11-23", platform: "instagram", error: "timeout" },
        { date: "2026-11-24", platform: "facebook", error: "rate limit" },
      ],
    });
    expect(out.error).toBe(true);
    expect(out.message).toContain("Generated 19 of 21 posts. 2 failed");
    expect(out.message).toContain("2026-11-23 instagram");
    expect(out.message).toContain("2026-11-24 facebook");
  });

  it("reports accurate counts on success and skipped posts", () => {
    expect(weekGenerateMessage("all", { total: 21, succeeded: 21, failed: 0, skipped: 0 })).toEqual({
      error: false,
      message: "Pillar draft and 21 posts generated.",
    });
    expect(weekGenerateMessage("posts", { total: 21, succeeded: 19, failed: 0, skipped: 2 })).toEqual({
      error: false,
      message: "19 posts generated from pillar.md. Kept 2 reviewed or exported post(s) unchanged.",
    });
    const results = [{ notes: ["skipped_changed"] }, { notes: ["skipped_reviewed"] }, { notes: ["skipped_exported"] }, { notes: [] }];
    expect(weekGenerateMessage("posts", { total: 21, succeeded: 18, failed: 0, skipped: 3, results })).toEqual({
      error: false,
      message:
        "18 posts generated from pillar.md. Kept 2 reviewed or exported post(s) unchanged. Kept 1 post(s) that changed while the new posts were being written.",
    });
    expect(weekGenerateMessage("pillar")).toEqual({
      error: false,
      message: "Pillar draft generated and saved to pillar.md.",
    });
  });
});
