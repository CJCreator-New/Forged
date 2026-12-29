import { existsSync, promises as fs } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Deck } from "../deck";
import { CONTENT_ROOT, resolveContentPath } from "./paths";
import {
  assertDateInWeek,
  assertWeek,
  getWeekDates,
  listWeekDays,
  listWeeks,
  readBrief,
  readPillar,
  readWeekDeck,
  readWeekPost,
  readWeekState,
  saveBrief,
  savePillar,
  saveWeekDeck,
  saveWeekPost,
  updatePillarBody,
  updateWeekPost,
} from "./weeks";
import { writeFileAtomic } from "./atomic";

vi.mock("./atomic", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./atomic")>();
  return { ...actual, writeFileAtomic: vi.fn(actual.writeFileAtomic) };
});

const WEEK = "2098-W36";
const DATES = getWeekDates(WEEK);

function sampleDeck(date: string, channel: "instagram" | "facebook" | "linkedin" = "instagram"): Deck {
  return {
    deck_id: `${date}-${channel}`,
    channel,
    size: { w: 1080, h: 1350 },
    theme: "clean-light",
    colors: { bg: "#ffffff", text: "#111111", accent: "#2563eb", muted: "#6b7280" },
    styling: { corner: "rounded", card: "flat", padding: "medium" },
    icons_on: false,
    logo_on: false,
    slides: [
      { type: "cover", title: "Slide 1", body: "Cover", icon: null },
      { type: "point", title: "Slide 2", body: "Point 1", icon: null },
      { type: "point", title: "Slide 3", body: "Point 2", icon: null },
      { type: "point", title: "Slide 4", body: "Point 3", icon: null },
      { type: "point", title: "Slide 5", body: "Point 4", icon: null },
      { type: "point", title: "Slide 6", body: "Point 5", icon: null },
      { type: "cta", title: "Slide 7", body: "Follow for more", icon: null },
    ],
  };
}

afterEach(async () => {
  await fs.rm(resolveContentPath(`weeks/${WEEK}`), { recursive: true, force: true });
});

describe("weeks store", () => {
  it("validates ISO weeks and computes 7 Monday-Sunday dates", () => {
    expect(assertWeek("2026-W48")).toBe("2026-W48");
    expect(assertWeek("2026-W53")).toBe("2026-W53");
    expect(getWeekDates("2026-W48")).toEqual([
      "2026-11-23",
      "2026-11-24",
      "2026-11-25",
      "2026-11-26",
      "2026-11-27",
      "2026-11-28",
      "2026-11-29",
    ]);
    expect(DATES).toHaveLength(7);

    expect(() => assertWeek("2026-W00")).toThrow();
    expect(() => assertWeek("2026-W54")).toThrow();
    expect(() => assertWeek("2025-W53")).toThrow(/week 53/);
    expect(() => assertWeek("../2026-W01")).toThrow();
    expect(() => assertWeek("2026-11")).toThrow();

    expect(assertDateInWeek("2026-W48", "2026-11-23")).toBe("2026-11-23");
    expect(assertDateInWeek("2026-W48", "2026-11-29")).toBe("2026-11-29");
    expect(() => assertDateInWeek("2026-W48", "2026-11-30")).toThrow(/does not belong/);
    expect(() => assertDateInWeek("2026-W48", "2026-11-22")).toThrow(/does not belong/);
  });

  it("saves and reads brief.md and pillar.md", async () => {
    const bRel = await saveBrief(WEEK, {
      goal: "Launch Q4 ops guide",
      audience: "Ops leads",
      key_points: ["Audit handoffs", "Measure cycle time"],
      cta: "Download the checklist",
      topic: "Ops",
      angle: "Stop automating broken steps",
    });
    expect(bRel).toBe(`weeks/${WEEK}/brief.md`);
    const brief = await readBrief(WEEK);
    expect(brief.data.goal).toBe("Launch Q4 ops guide");
    expect(brief.data.audience).toBe("Ops leads");
    expect(brief.body).toContain("Audit handoffs");

    const pRel = await savePillar(WEEK, {
      topic: "Ops",
      angle: "Stop automating broken steps",
      model: "openrouter/test",
      body: "Long form pillar content here.",
    });
    expect(pRel).toBe(`weeks/${WEEK}/pillar.md`);
    const pillar = await readPillar(WEEK);
    expect(pillar.data.model).toBe("openrouter/test");
    expect(pillar.body.trim()).toBe("Long form pillar content here.");
  });

  it("drops the health claim override when the text changes, and keeps it for other edits", async () => {
    const date = DATES[0];
    await saveWeekPost({ week: WEEK, date, platform: "linkedin", topic: "t", angle: "a", length: "short", humanised: false, format: "text", model: "m", body: "Old text." });
    await updateWeekPost(WEEK, date, "linkedin", { health_claim_override: true });
    await updateWeekPost(WEEK, date, "linkedin", { edit_rating: 4, body: "Old text." });
    expect((await readWeekPost(WEEK, date, "linkedin"))?.data.health_claim_override).toBe(true);
    await updateWeekPost(WEEK, date, "linkedin", { body: "New text: this cures cancer." });
    expect((await readWeekPost(WEEK, date, "linkedin"))?.data.health_claim_override).toBeUndefined();
  });

  it("saves, reads, lists, and updates week posts and decks", async () => {
    const day0 = DATES[0];
    const rel = await saveWeekPost({
      week: WEEK,
      date: day0,
      platform: "linkedin",
      topic: "Ops",
      angle: "Angle 1",
      format: "text",
      model: "test/model",
      body: "LinkedIn body",
      length: "medium",
      humanised: true,
      rawBody: "Raw LinkedIn body",
    });
    expect(rel).toBe(`weeks/${WEEK}/days/${day0}/linkedin.md`);
    expect(existsSync(path.join(CONTENT_ROOT, "weeks", WEEK, "days", day0, "raw", "linkedin.md"))).toBe(true);

    const post = await readWeekPost(WEEK, day0, "linkedin");
    expect(post.data).toMatchObject({
      id: `${day0}-linkedin`,
      week: WEEK,
      platform: "linkedin",
      status: "draft",
      review_required: false,
      edit_rating: null,
      humanised: true,
    });

    const updated = await updateWeekPost(WEEK, day0, "linkedin", {
      status: "reviewed",
      review_required: true,
      edit_rating: "light",
    });
    expect(updated.data.status).toBe("reviewed");
    expect(updated.data.review_required).toBe(true);
    expect(updated.data.edit_rating).toBe(3);

    const updatedNum = await updateWeekPost(WEEK, day0, "linkedin", { edit_rating: 4 });
    expect(updatedNum.data.edit_rating).toBe(4);

    await expect(
      updateWeekPost(WEEK, day0, "linkedin", { status: "published" as never }),
    ).rejects.toThrow(/Status/);
    await expect(
      updateWeekPost(WEEK, day0, "linkedin", { edit_rating: "bad" as never }),
    ).rejects.toThrow(/edit_rating/);

    const deckRel = await saveWeekDeck(WEEK, day0, "instagram", sampleDeck(day0, "instagram"));
    expect(deckRel).toBe(`weeks/${WEEK}/days/${day0}/instagram-deck.json`);
    await expect(saveWeekDeck(WEEK, day0, "instagram", sampleDeck(day0, "instagram"))).rejects.toThrow(
      /already exists/,
    );
    expect(await readWeekDeck(WEEK, day0, "instagram")).not.toBeNull();
    expect(await readWeekDeck(WEEK, day0, "facebook")).toBeNull();

    expect(await listWeekDays(WEEK)).toEqual([day0]);
    expect(await listWeeks()).toContain(WEEK);

    const state = await readWeekState(WEEK);
    expect(state.week).toBe(WEEK);
    expect(state.days).toHaveLength(1);
    expect(state.days[0].posts).toHaveLength(1);
    expect(state.days[0].decks).toHaveLength(1);
  });

  it("blocks path traversal on all week helpers", async () => {
    await expect(saveBrief("../x", "goal")).rejects.toThrow();
    await expect(savePillar("../x", "body")).rejects.toThrow();
    await expect(readWeekPost(WEEK, "../x", "linkedin")).rejects.toThrow();
    await expect(readWeekPost(WEEK, DATES[0], "../x")).rejects.toThrow();
    await expect(saveWeekDeck(WEEK, DATES[0], "../x", sampleDeck(DATES[0]))).rejects.toThrow();
  });

  it("validates format on saveBrief/saveWeekPost and removes stale raw file when humanised=false", async () => {
    await expect(saveBrief(WEEK, { goal: "Goal", format: "video" as never })).rejects.toThrow(/format/);
    const day0 = DATES[0];
    await expect(
      saveWeekPost({
        week: WEEK,
        date: day0,
        platform: "linkedin",
        topic: "Ops",
        angle: "A",
        format: "video" as never,
        model: "m",
        body: "b",
        length: "medium",
        humanised: false,
      }),
    ).rejects.toThrow(/format/);

    await saveWeekPost({
      week: WEEK,
      date: day0,
      platform: "linkedin",
      topic: "Ops",
      angle: "A",
      model: "m",
      body: "Humanised",
      length: "medium",
      humanised: true,
      rawBody: "Raw",
    });
    const rawFile = path.join(CONTENT_ROOT, "weeks", WEEK, "days", day0, "raw", "linkedin.md");
    expect(existsSync(rawFile)).toBe(true);

    await saveWeekPost({
      week: WEEK,
      date: day0,
      platform: "linkedin",
      topic: "Ops",
      angle: "A",
      model: "m",
      body: "Unhumanised",
      length: "medium",
      humanised: false,
    });
    expect(existsSync(rawFile)).toBe(false);
  });

  it("updatePillarBody keeps a YAML timestamp created date instead of resetting it", async () => {
    const abs = resolveContentPath(`weeks/${WEEK}/pillar.md`);
    await fs.mkdir(path.dirname(abs), { recursive: true });
    await fs.writeFile(abs, "---\ntopic: T\nmodel: m\ncreated: 2026-11-24T09:00:00.000Z\n---\nold body\n", "utf8");
    await updatePillarBody(WEEK, "new body");
    const pillar = await readPillar(WEEK);
    expect(pillar.body.trim()).toBe("new body");
    expect(new Date(pillar.data.created as string | Date).toISOString()).toBe("2026-11-24T09:00:00.000Z");
  });

  it("saves week decks atomically and still refuses to overwrite", async () => {
    const day0 = DATES[0];
    const abs = resolveContentPath(`weeks/${WEEK}/days/${day0}/facebook-deck.json`);
    vi.mocked(writeFileAtomic).mockRejectedValueOnce(new Error("disk full"));
    await expect(saveWeekDeck(WEEK, day0, "facebook", sampleDeck(day0, "facebook"))).rejects.toThrow(/disk full/);
    expect(existsSync(abs)).toBe(false);

    await saveWeekDeck(WEEK, day0, "facebook", sampleDeck(day0, "facebook"));
    expect(vi.mocked(writeFileAtomic)).toHaveBeenLastCalledWith(abs, `${JSON.stringify(sampleDeck(day0, "facebook"), null, 2)}\n`);
    const before = await fs.readFile(abs, "utf8");
    await expect(saveWeekDeck(WEEK, day0, "facebook", { ...sampleDeck(day0, "facebook"), deck_id: "x" })).rejects.toThrow(
      /already exists/,
    );
    expect(await fs.readFile(abs, "utf8")).toBe(before);
    await saveWeekDeck(WEEK, day0, "facebook", { ...sampleDeck(day0, "facebook"), deck_id: "x" }, { overwrite: true });
    expect(JSON.parse(await fs.readFile(abs, "utf8")).deck_id).toBe("x");
  });

  it("reads null and numeric free text without rewriting the file", async () => {
    const day0 = DATES[0];
    const abs = resolveContentPath(`weeks/${WEEK}/days/${day0}/linkedin.md`);
    await fs.mkdir(path.dirname(abs), { recursive: true });
    const raw = "---\nplatform: linkedin\nstatus: draft\ntopic: null\nangle: 2026\n---\n\nBody\n";
    await fs.writeFile(abs, raw, "utf8");
    const post = await readWeekPost(WEEK, day0, "linkedin");
    expect(post.data).toMatchObject({ topic: "", angle: "2026", status: "draft" });
    expect(await fs.readFile(abs, "utf8")).toBe(raw);

    await fs.writeFile(abs, "---\nstatus: live\n---\nBody\n", "utf8");
    await expect(readWeekPost(WEEK, day0, "linkedin")).rejects.toThrow(
      new RegExp(`content/weeks/${WEEK}/days/${day0}/linkedin\\.md: status`),
    );
  });

  it("refuses to replace an existing pillar without confirmReplace and backs up when confirmed", async () => {
    await savePillar(WEEK, { topic: "Ops", angle: "V1", model: "manual", body: "Original pillar" });
    await expect(
      savePillar(WEEK, { topic: "Ops", angle: "V2", model: "manual", body: "Replaced pillar" }),
    ).rejects.toThrow(/Confirm replace/);
    expect((await readPillar(WEEK)).body.trim()).toBe("Original pillar");

    await savePillar(WEEK, { topic: "Ops", angle: "V2", model: "manual", body: "Replaced pillar" }, { confirmReplace: true });
    expect((await readPillar(WEEK)).body.trim()).toBe("Replaced pillar");

    const weekFolder = resolveContentPath(`weeks/${WEEK}`);
    const backups = (await fs.readdir(weekFolder)).filter((name) => name.startsWith("pillar.backup-") && name.endsWith(".md"));
    expect(backups).toHaveLength(1);
    const backupContent = await fs.readFile(path.join(weekFolder, backups[0]), "utf8");
    expect(backupContent).toContain("Original pillar");

    await savePillar(WEEK, { topic: "Ops", angle: "V3", model: "manual", body: "Third pillar" }, { confirmReplace: true });
    const backupsAfter = (await fs.readdir(weekFolder)).filter((name) => name.startsWith("pillar.backup-") && name.endsWith(".md"));
    expect(backupsAfter).toHaveLength(2);
  });

  it("backs up brief.md only when its content changes, and reading and listing weeks ignore the backups", async () => {
    const folder = resolveContentPath(`weeks/${WEEK}`);
    const briefBackups = async () => (await fs.readdir(folder)).filter((name) => name.startsWith("brief.backup-"));

    await saveBrief(WEEK, { goal: "First goal", topic: "Ops" });
    await saveBrief(WEEK, { goal: "First goal", topic: "Ops" });
    expect(await briefBackups()).toEqual([]);

    const original = await fs.readFile(path.join(folder, "brief.md"), "utf8");
    await saveBrief(WEEK, { goal: "Second goal", topic: "Ops" });
    const backups = await briefBackups();
    expect(backups).toHaveLength(1);
    expect(await fs.readFile(path.join(folder, backups[0]), "utf8")).toBe(original);

    const state = await readWeekState(WEEK);
    expect(state.brief?.data.goal).toBe("Second goal");
    expect(state.days).toEqual([]);
    expect((await listWeeks()).filter((w) => w === WEEK)).toEqual([WEEK]);
  });
});
