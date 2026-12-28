import { describe, expect, it } from "vitest";
import type { z } from "zod";
import {
  ANGLE_MAX,
  DeckBody,
  DraftBody,
  IconsQuery,
  IdeasBody,
  JsonObject,
  PerfUpsertBody,
  PickBody,
  WeekPatchBody,
  WeekPostBody,
  WeekRegenerateBody,
} from "./requests";

const WEEK = "2026-W48";
const MON = "2026-11-23";

function error(schema: z.ZodTypeAny, input: unknown): string | undefined {
  const r = schema.safeParse(input);
  return r.success ? undefined : r.error.issues[0]?.message;
}

describe("request schemas", () => {
  it("JsonObject accepts objects only", () => {
    expect(JsonObject.safeParse({ a: 1 }).success).toBe(true);
    expect(error(JsonObject, [1])).toBe("Send the request as a JSON object.");
    expect(error(JsonObject, null)).toBe("Send the request as a JSON object.");
  });

  it("IdeasBody trims and bounds the topic", () => {
    expect(IdeasBody.parse({ topic: "  ai  " })).toEqual({ topic: "ai" });
    expect(error(IdeasBody, { topic: "   " })).toBe("Please type a topic.");
    expect(error(IdeasBody, { topic: "a".repeat(301) })).toMatch(/too long/);
  });

  it("DraftBody checks the date and platform names", () => {
    expect(DraftBody.parse({ date: MON, topic: " t ", angle: "a" })).toEqual({ date: MON, topic: "t", angle: "a" });
    expect(error(DraftBody, { date: "2026-02-30", topic: "t", angle: "a" })).toMatch(/calendar date/);
    expect(error(DraftBody, { date: MON, topic: "t", angle: "a", platforms: ["tiktok"] })).toMatch(/Platform must be one of/);
    expect(error(DraftBody, { date: MON, topic: "t", angle: "a", platforms: [] })).toBe("Pick at least one platform.");
    expect(error(DraftBody, { date: MON, topic: "t", angle: "a", platforms: "linkedin" })).toBe("Platforms must be a list of names.");
  });

  it("DraftBody and DeckBody share one angle cap", () => {
    expect(ANGLE_MAX).toBe(1000);
    const draft = { date: MON, topic: "t" };
    const deck = { date: MON, topic: "t", channel: "linkedin" };
    expect(DraftBody.safeParse({ ...draft, angle: "a".repeat(ANGLE_MAX) }).success).toBe(true);
    expect(DeckBody.safeParse({ ...deck, angle: "a".repeat(ANGLE_MAX) }).success).toBe(true);
    expect(DraftBody.safeParse({ ...draft, angle: "a".repeat(ANGLE_MAX + 1) }).success).toBe(false);
    expect(DeckBody.safeParse({ ...deck, angle: "a".repeat(ANGLE_MAX + 1) }).success).toBe(false);
  });

  it("PickBody drops a client voiceFile and keeps the other fields", () => {
    expect(PickBody.parse({ date: MON, slug: "ai", angleTitle: "A", voiceFile: "../../secret.md" })).toEqual({
      date: MON,
      slug: "ai",
      angleTitle: "A",
    });
    expect(error(PickBody, [1])).toBe("Send the request as a JSON object.");
  });

  it("DeckBody validates colours, theme and styling", () => {
    const good = { date: MON, topic: "t", angle: "a", channel: "linkedin" };
    expect(DeckBody.parse({ ...good, colors: { accent: "#112233", bg: "" } }).colors).toEqual({ accent: "#112233" });
    expect(error(DeckBody, { ...good, colors: { neon: "#112233" } })).toBe('Unknown colour "neon".');
    expect(error(DeckBody, { ...good, colors: { bg: "red" } })).toBe('Colour "bg" must be a hex value like #1a2b3c.');
    expect(error(DeckBody, { ...good, theme: "neon" })).toMatch(/Theme must be one of/);
    expect(error(DeckBody, { ...good, styling: { corner: "square", card: "flat" } })).toMatch(/Styling needs/);
    expect(error(DeckBody, { ...good, iconsOn: "yes" })).toBe("Icons and logo must be on or off.");
    expect(error(DeckBody, { ...good, channel: "tiktok" })).toMatch(/Channel must be one of/);
  });

  it("WeekRegenerateBody checks the date against the week and keeps only given options", () => {
    expect(WeekRegenerateBody.parse({ week: WEEK, date: MON, platform: "facebook", length: "short" })).toEqual({
      week: WEEK,
      date: MON,
      channel: "facebook",
      opts: { length: "short" },
    });
    expect(error(WeekRegenerateBody, { week: WEEK, date: "2026-11-30", channel: "linkedin" })).toMatch(/does not belong/);
    expect(error(WeekRegenerateBody, { week: WEEK, date: MON, channel: "tiktok" })).toMatch(/Platform must be one of/);
    expect(error(WeekRegenerateBody, { week: "../x", date: MON, channel: "linkedin" })).toMatch(/YYYY-Www/);
  });

  it("WeekPostBody needs a brief unless only posts are generated", () => {
    expect(WeekPostBody.parse({ week: WEEK, action: "posts", concurrency: 2 })).toEqual({
      week: WEEK,
      action: "posts",
      postOpts: { concurrency: 2 },
    });
    expect(WeekPostBody.parse({ week: WEEK, brief: " Goal " })).toMatchObject({ action: "all", brief: "Goal" });
    expect(error(WeekPostBody, { week: WEEK })).toMatch(/campaign brief/);
    expect(error(WeekPostBody, { week: WEEK, brief: { goal: "g", format: "video" } })).toBe("brief.format must be text or carousel.");
    expect(error(WeekPostBody, { week: WEEK, brief: { goal: "g", key_points: [1] } })).toMatch(/key_points/);
    expect(error(WeekPostBody, { week: WEEK, brief: "g", dayFormats: { "2026-11-30": "text" } })).toMatch(/does not belong/);
    expect(error(WeekPostBody, { week: WEEK, brief: "g", dayAngles: { [MON]: 3 } })).toMatch(/dayAngles/);
    expect(error(WeekPostBody, { week: WEEK, brief: "g", action: "nope" })).toMatch(/action must be/);
  });

  it("WeekPostBody validates every brief field and confirmReplace", () => {
    const validBrief = {
      goal: "Launch Q4 guide",
      audience: "Ops leads",
      topic: "AI Ops",
      angle: "Fix handoffs first",
      cta: "Reply for checklist",
      link: "https://example.com/guide",
      key_points: ["Point 1", "Point 2"],
      format: "text",
      review_required: false,
    };
    expect(WeekPostBody.parse({ week: WEEK, brief: validBrief, confirmReplace: true })).toMatchObject({
      week: WEEK,
      action: "all",
      confirmReplace: true,
      brief: validBrief,
    });
    expect(error(WeekPostBody, { week: WEEK, brief: { goal: "g", audience: 123 } })).toBe("brief.audience must be a string.");
    expect(error(WeekPostBody, { week: WEEK, brief: { goal: "g", cta: true } })).toBe("brief.cta must be a string.");
    expect(error(WeekPostBody, { week: WEEK, brief: { goal: "g", topic: ["a"] } })).toBe("brief.topic must be a string.");
    expect(error(WeekPostBody, { week: WEEK, brief: { goal: "g", angle: null } })).toBe("brief.angle must be a string.");
    expect(error(WeekPostBody, { week: WEEK, brief: { goal: "g", link: "not-a-url" } })).toBe(
      "brief.link must be a valid http or https URL.",
    );
    expect(error(WeekPostBody, { week: WEEK, brief: { goal: "g", link: 42 } })).toBe("brief.link must be a string.");
    expect(error(WeekPostBody, { week: WEEK, brief: { goal: "g", extra: "bad" } })).toMatch(/Unrecognized key/);
    expect(error(WeekPostBody, { week: WEEK, brief: "g", confirmReplace: "yes" })).toBe("confirmReplace must be a boolean.");
  });

  it("WeekPatchBody splits pillar edits from post edits", () => {
    expect(WeekPatchBody.parse({ week: WEEK, pillar: "Text" })).toEqual({ kind: "pillar", week: WEEK, pillar: "Text" });
    expect(WeekPatchBody.parse({ week: WEEK, date: MON, channel: "linkedin", edit_rating: null, status: "reviewed" })).toEqual({
      kind: "post",
      week: WEEK,
      date: MON,
      platform: "linkedin",
      patch: { edit_rating: null, status: "reviewed" },
    });
    expect(error(WeekPatchBody, { week: WEEK })).toBe("Provide either pillar or date + channel with fields to update.");
    expect(error(WeekPatchBody, { week: WEEK, pillar: "  " })).toBe("pillar must be a non-empty string.");
    expect(error(WeekPatchBody, { week: WEEK, date: MON, channel: "linkedin", status: "bad" })).toMatch(/status must be one of/);
  });

  it("PerfUpsertBody fills post_id from date and platform", () => {
    expect(PerfUpsertBody.parse({ date: MON, platform: "linkedin", reach: 1 }).post_id).toBe(`${MON}-linkedin`);
    expect(error(PerfUpsertBody, {})).toBe("Provide post_id, or both date and platform.");
    expect(PerfUpsertBody.safeParse({ post_id: "x", extra: 1 }).success).toBe(false);
  });

  it("IconsQuery defaults and bounds the search text", () => {
    expect(IconsQuery.parse({})).toEqual({ q: "" });
    expect(error(IconsQuery, { q: "a".repeat(61) })).toBe("The search text is too long.");
  });
});
