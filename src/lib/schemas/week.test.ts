import { describe, expect, it } from "vitest";
import { assertDateInWeek, assertWeek, getWeekDates, isoWeekMonday } from "./calendar";
import { BriefFrontmatterSchema, PillarFrontmatterSchema, WeekStateSchema } from "./week";

describe("week calendar", () => {
  it("rejects weeks whose days fall outside four-digit years", () => {
    expect(() => assertWeek("9999-W52")).toThrow(/out of range/);
    expect(getWeekDates("9999-W51").every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))).toBe(true);
  });

  it("finds the ISO Monday and the seven dates", () => {
    expect(isoWeekMonday(2026, 1).toISOString().slice(0, 10)).toBe("2025-12-29");
    expect(getWeekDates("2026-W48")).toEqual([
      "2026-11-23",
      "2026-11-24",
      "2026-11-25",
      "2026-11-26",
      "2026-11-27",
      "2026-11-28",
      "2026-11-29",
    ]);
  });

  it("rejects bad weeks and dates outside the week", () => {
    expect(() => assertWeek("2026-48")).toThrow(/YYYY-Www/);
    expect(() => assertWeek("2026-W00")).toThrow(/Invalid week/);
    expect(() => assertWeek("2025-W53")).toThrow(/week 53/);
    expect(assertWeek("2026-W53")).toBe("2026-W53");
    expect(() => assertDateInWeek("2026-W48", "2026-11-30")).toThrow(/does not belong/);
  });
});

describe("week schemas", () => {
  it("accepts a brief as saved and an older brief with string key points", () => {
    const saved = {
      week: "2099-W02",
      goal: "Launch",
      audience: null,
      key_points: ["a", "b"],
      cta: null,
      link: null,
      topic: "Launch",
      angle: "Launch",
      format: "carousel",
      review_required: false,
      updated: "2099-01-05T00:00:00.000Z",
    };
    expect(BriefFrontmatterSchema.parse(saved)).toEqual(saved);
    expect(BriefFrontmatterSchema.parse({ goal: "Old", key_points: "a\nb" })).toEqual({ goal: "Old", key_points: "a\nb" });
    expect(BriefFrontmatterSchema.safeParse({ format: "video" }).success).toBe(false);
  });

  it("accepts a minimal pillar", () => {
    expect(PillarFrontmatterSchema.parse({ week: "2099-W02" })).toEqual({ week: "2099-W02" });
  });

  it("validates a week state and rejects a post with an invalid status", () => {
    const state = {
      week: "2099-W02",
      brief: null,
      pillar: { path: "weeks/2099-W02/pillar.md", data: { topic: "T" }, body: "\nP\n" },
      days: [
        {
          date: "2099-01-05",
          posts: [{ platform: "linkedin", path: "p.md", data: { status: "reviewed" }, body: "B" }],
          decks: [{ channel: "instagram", path: "d.json", deck: { slides: [] } }],
        },
      ],
    };
    expect(WeekStateSchema.parse(state)).toEqual(state);
    const bad = structuredClone(state);
    bad.days[0].posts[0].data.status = "live";
    expect(WeekStateSchema.safeParse(bad).success).toBe(false);
  });

  it("reads null and numeric free-text brief and pillar fields as strings", () => {
    expect(BriefFrontmatterSchema.parse({ goal: 10, topic: null, angle: 3.5, audience: 7, cta: 1 })).toEqual({
      goal: "10",
      topic: "",
      angle: "3.5",
      audience: "7",
      cta: "1",
    });
    expect(BriefFrontmatterSchema.parse({ goal: null })).toEqual({ goal: "" });
    expect(PillarFrontmatterSchema.parse({ topic: 2026, angle: null })).toEqual({ topic: "2026", angle: "" });
    expect(BriefFrontmatterSchema.safeParse({ format: null }).success).toBe(false);
  });
});
