import { describe, expect, it, vi } from "vitest";
import type { LogEntry } from "../store/log";
import { rankAngles } from "./rank";

function makeEntry(i: number, over: Partial<LogEntry> = {}): LogEntry {
  const day = String((i % 28) + 1).padStart(2, "0");
  return {
    date: `2026-11-${day}`,
    post_id: `2026-11-${day}-linkedin-${i}`,
    platform: "linkedin",
    topic: "AI",
    format: "text",
    length: "medium",
    variant: 1,
    minutes: 10,
    edit_rating: "as-is",
    reach: 1000,
    followers: 10,
    ...over,
  };
}

describe("rankAngles", () => {
  it("stays inactive with 19 logged posts and activates at 20", () => {
    const nineteen = Array.from({ length: 19 }, (_, i) => makeEntry(i));
    const res19 = rankAngles(nineteen);
    expect(res19).toEqual({
      active: false,
      loggedCount: 19,
      threshold: 20,
      needed: 1,
      ranked: [],
    });

    const twenty = [...nineteen, makeEntry(19)];
    const res20 = rankAngles(twenty);
    expect(res20.active).toBe(true);
    expect(res20.loggedCount).toBe(20);
    expect(res20.threshold).toBe(20);
    expect(res20.needed).toBe(0);
    expect(res20.ranked).toHaveLength(1);
    expect(res20.ranked[0]).toMatchObject({
      topic: "AI",
      format: "text",
      count: 20,
      avgReach: 1000,
      avgEditRating: 3,
    });
    expect(res20.ranked[0].reason).toContain("20");
    expect(res20.ranked[0].reason).toContain("AI");
    expect(res20.ranked[0].reason).toContain("1,000");
  });

  it("does not count entries with reach: null toward the 20-post threshold", () => {
    const entries = [
      ...Array.from({ length: 19 }, (_, i) => makeEntry(i, { reach: 500 })),
      makeEntry(19, { reach: null }),
    ];
    const res = rankAngles(entries);
    expect(res.active).toBe(false);
    expect(res.loggedCount).toBe(19);
    expect(res.needed).toBe(1);
  });

  it("excludes topic+format groups with fewer than 3 posts", () => {
    const entries = [
      ...Array.from({ length: 4 }, (_, i) =>
        makeEntry(i, { topic: "AI", format: "carousel", reach: 1200 }),
      ),
      ...Array.from({ length: 14 }, (_, i) =>
        makeEntry(i + 4, { topic: "Ops", format: "text", reach: 800 }),
      ),
      ...Array.from({ length: 2 }, (_, i) =>
        makeEntry(i + 18, { topic: "Hiring", format: "carousel", reach: 5000 }),
      ),
    ];

    const res = rankAngles(entries);
    expect(res.active).toBe(true);
    expect(res.ranked.map((r) => `${r.topic}:${r.format}`)).toEqual([
      "AI:carousel",
      "Ops:text",
    ]);
  });

  it("breaks equal avgReach ties with avgEditRating descending, then alphabetically", () => {
    const entries = [
      ...Array.from({ length: 3 }, (_, i) =>
        makeEntry(i, { topic: "TopicB", format: "text", reach: 1000, edit_rating: "light" }),
      ),
      ...Array.from({ length: 3 }, (_, i) =>
        makeEntry(i + 3, { topic: "TopicA", format: "text", reach: 1000, edit_rating: "as-is" }),
      ),
      ...Array.from({ length: 3 }, (_, i) =>
        makeEntry(i + 6, { topic: "TopicC", format: "text", reach: 1000, edit_rating: "light" }),
      ),
      ...Array.from({ length: 11 }, (_, i) =>
        makeEntry(i + 9, { topic: "Filler", format: "text", reach: 500, edit_rating: "rewrite" }),
      ),
    ];

    const res = rankAngles(entries);
    expect(res.ranked.map((r) => r.topic)).toEqual([
      "TopicA",
      "TopicB",
      "TopicC",
      "Filler",
    ]);
  });

  it("is deterministic and makes zero network calls", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const entries = Array.from({ length: 20 }, (_, i) =>
      makeEntry(i, { topic: i % 2 === 0 ? "AI" : "Ops", reach: 1000 + i * 10 }),
    );

    const first = rankAngles(entries);
    const second = rankAngles(entries);

    expect(first).toEqual(second);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("averages edit ratings over rated posts only, so unrated posts do not drag the score down", () => {
    const entries = [
      makeEntry(0, { edit_rating: "as-is" }),
      makeEntry(1, { edit_rating: null }),
      makeEntry(2, { edit_rating: null }),
    ];
    const [group] = rankAngles(entries, { min_posts: 3, min_group: 3 }).ranked;
    expect(group.avgEditRating).toBe(3);
    expect(group.reason).toContain("avg edit rating 3.0/3");
    const unrated = rankAngles(entries.map((e) => ({ ...e, edit_rating: null })), { min_posts: 3, min_group: 3 });
    expect(unrated.ranked[0].avgEditRating).toBe(0);
  });

  it("picks the same casing on a tie whatever the row order", () => {
    const rows = [makeEntry(1, { topic: "a" }), makeEntry(2, { topic: "A" })];
    const opts = { min_posts: 1, min_group: 2 };
    const topics = [rows, [...rows].reverse()].map((r) => rankAngles(r, opts).ranked.map((g) => g.topic));
    expect(topics[0]).toEqual(["A"]);
    expect(topics[1]).toEqual(["A"]);
  });

  it("groups topics case-insensitively, trims them and shows the most frequent casing", () => {
    const topics = ["AI", "ai ", " Ai", "ai", "ai", "AI", "Ai", "ai"];
    const entries = Array.from({ length: 20 }, (_, i) => makeEntry(i, { topic: topics[i % topics.length] }));
    const res = rankAngles(entries);
    expect(res.ranked).toHaveLength(1);
    expect(res.ranked[0]).toMatchObject({ topic: "ai", count: 20 });
    expect(res.ranked[0].reason).toContain("20 ai text");
  });
});
