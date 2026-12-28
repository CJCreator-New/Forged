import { existsSync, mkdirSync, promises as fs, rmSync } from "node:fs";
import path from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const tmpState = vi.hoisted(() => ({ dir: "" }));

vi.mock("./paths", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./paths")>();
  const fsSync = await import("node:fs");
  const osMod = await import("node:os");
  const pathMod = await import("node:path");
  tmpState.dir = fsSync.mkdtempSync(pathMod.join(osMod.tmpdir(), "postline-log-test-"));
  const root = tmpState.dir;
  return {
    ...actual,
    CONTENT_ROOT: root,
    resolveContentPath: (relativePath: string) => {
      if (typeof relativePath !== "string" || relativePath.length === 0) {
        throw new Error("Path must be a non-empty string.");
      }
      if (relativePath.includes("\0")) {
        throw new Error("Path contains an invalid character.");
      }
      const absolute = path.resolve(tmpState.dir, relativePath);
      const rel = path.relative(tmpState.dir, absolute);
      if (rel === "" || rel.startsWith("..") || path.isAbsolute(rel)) {
        throw new Error(`Path is outside content/: ${relativePath}`);
      }
      return absolute;
    },
  };
});

import {
  LOG_COLUMNS,
  LOG_FILE,
  collectPostMetadata,
  readLog,
  resetLog,
  mergedLog,
  scanPostMetadata,
  upsertLogEntry,
} from "./log";
import { CONTENT_ROOT, resolveContentPath } from "./paths";
import { savePost } from "./posts";
import { saveWeekPost } from "./weeks";

const LOG_ABS = path.join(CONTENT_ROOT, LOG_FILE);
const DAILY_DATE = "2099-07-14";
const WEEK = "2099-W29";
const WEEK_DATE = "2099-07-15";

beforeEach(async () => {
  mkdirSync(tmpState.dir, { recursive: true });
  await fs.rm(LOG_ABS, { force: true });
});

afterEach(async () => {
  await fs.rm(LOG_ABS, { force: true });
  await fs.rm(resolveContentPath(`daily/${DAILY_DATE}`), { recursive: true, force: true });
  await fs.rm(resolveContentPath(`daily/${WEEK_DATE}`), { recursive: true, force: true });
  await fs.rm(resolveContentPath(`weeks/${WEEK}`), { recursive: true, force: true });
});

afterAll(() => {
  rmSync(tmpState.dir, { recursive: true, force: true });
});

describe("log store", () => {
  it("returns empty array when content/log.md does not exist", async () => {
    expect(await readLog()).toEqual([]);
  });

  it("writes and parses the exact 11-column markdown table", async () => {
    expect(LOG_COLUMNS).toEqual([
      "date",
      "post_id",
      "platform",
      "topic",
      "format",
      "length",
      "variant",
      "minutes",
      "edit_rating",
      "reach",
      "followers",
    ]);

    await upsertLogEntry({
      date: DAILY_DATE,
      post_id: `${DAILY_DATE}-linkedin`,
      platform: "linkedin",
      topic: "AI | Ops",
      format: "carousel",
      length: "long",
      variant: 2,
      minutes: 15,
      edit_rating: 4,
      reach: 1200,
      followers: 42,
    });

    const raw = await fs.readFile(LOG_ABS, "utf8");
    expect(raw).toContain(`| ${LOG_COLUMNS.join(" | ")} |`);

    const entries = await readLog();
    expect(entries).toEqual([
      {
        date: DAILY_DATE,
        post_id: `${DAILY_DATE}-linkedin`,
        platform: "linkedin",
        topic: "AI | Ops",
        format: "carousel",
        length: "long",
        variant: 2,
        minutes: 15,
        edit_rating: 4,
        reach: 1200,
        followers: 42,
      },
    ]);
  });

  it("aggregates metadata from content/daily/ and content/weeks/ and preserves metrics on sync", async () => {
    await savePost({
      date: DAILY_DATE,
      platform: "linkedin",
      topic: "AI",
      angle: "Angle 1",
      model: "test/model",
      body: "Daily post body",
      length: "short",
      humanised: false,
    });

    await saveWeekPost({
      week: WEEK,
      date: WEEK_DATE,
      platform: "instagram",
      topic: "Product",
      angle: "Angle 2",
      format: "carousel",
      model: "test/model",
      body: "Week post body",
      length: "medium",
      humanised: true,
      editRating: "light",
    });

    const meta = await collectPostMetadata();
    const ids = meta.map((m) => m.post_id);
    expect(ids).toContain(`${DAILY_DATE}-linkedin`);
    expect(ids).toContain(`${WEEK}-${WEEK_DATE}-instagram`);

    await upsertLogEntry({
      post_id: `${DAILY_DATE}-linkedin`,
      reach: 950,
      followers: 12,
    });

    const synced = await mergedLog();
    const dailyRow = synced.find((e) => e.post_id === `${DAILY_DATE}-linkedin`);
    const weekRow = synced.find((e) => e.post_id === `${WEEK}-${WEEK_DATE}-instagram`);

    expect(dailyRow).toMatchObject({
      date: DAILY_DATE,
      platform: "linkedin",
      topic: "AI",
      length: "short",
      reach: 950,
      followers: 12,
    });
    expect(weekRow).toMatchObject({
      date: WEEK_DATE,
      platform: "instagram",
      topic: "Product",
      format: "carousel",
      length: "medium",
      edit_rating: 3,
      reach: null,
      followers: null,
    });
  });

  it("resetLog clears performance columns without touching content/daily/ or content/weeks/", async () => {
    const dailyRel = await savePost({
      date: DAILY_DATE,
      platform: "linkedin",
      topic: "AI",
      angle: "Angle 1",
      model: "test/model",
      body: "Keep me intact",
      length: "medium",
      humanised: false,
    });
    const weekRel = await saveWeekPost({
      week: WEEK,
      date: WEEK_DATE,
      platform: "facebook",
      topic: "Design",
      angle: "Angle 2",
      model: "test/model",
      body: "Keep week post intact",
      length: "short",
      humanised: false,
    });

    await upsertLogEntry({
      post_id: `${DAILY_DATE}-linkedin`,
      minutes: 10,
      edit_rating: "as-is",
      reach: 2000,
      followers: 50,
    });

    const cleared = await resetLog();
    const row = cleared.find((e) => e.post_id === `${DAILY_DATE}-linkedin`);
    expect(row).toMatchObject({
      post_id: `${DAILY_DATE}-linkedin`,
      minutes: null,
      edit_rating: null,
      reach: null,
      followers: null,
    });

    expect(existsSync(resolveContentPath(dailyRel))).toBe(true);
    expect(existsSync(resolveContentPath(weekRel))).toBe(true);
    expect(await fs.readFile(resolveContentPath(dailyRel), "utf8")).toContain("Keep me intact");
    expect(await fs.readFile(resolveContentPath(weekRel), "utf8")).toContain("Keep week post intact");
  });

  it("rejects invalid inputs on upsertLogEntry", async () => {
    await expect(upsertLogEntry({ post_id: "" })).rejects.toThrow();
    await expect(
      upsertLogEntry({ post_id: `${DAILY_DATE}-linkedin`, reach: -1 }),
    ).rejects.toThrow(/non-negative/);
    await expect(
      upsertLogEntry({
        post_id: `${DAILY_DATE}-linkedin`,
        platform: "linkedin",
        edit_rating: "bad" as never,
      }),
    ).rejects.toThrow(/edit_rating/);
    await expect(
      upsertLogEntry({ post_id: "no-date-here", platform: "linkedin" }),
    ).rejects.toThrow(/date/);
  });

  it("preserves existing topic on upsertLogEntry when post metadata has an empty topic", async () => {
    await savePost({
      date: DAILY_DATE,
      platform: "linkedin",
      topic: "",
      angle: "Angle",
      model: "test/model",
      body: "Post body",
      length: "medium",
      humanised: false,
    });

    await upsertLogEntry({
      post_id: `${DAILY_DATE}-linkedin`,
      topic: "AI",
      reach: 500,
    });

    const updated = await upsertLogEntry({
      post_id: `${DAILY_DATE}-linkedin`,
      reach: 900,
    });

    expect(updated.topic).toBe("AI");
    expect(updated.reach).toBe(900);
  });

  it("concurrent upserts for different posts never lose an update", async () => {
    const ids = ["a", "b", "c", "d", "e", "f"].map((s) => `${DAILY_DATE}-${s}`);
    await Promise.all(ids.map((post_id, i) => upsertLogEntry({ post_id, platform: "linkedin", reach: i })));
    const entries = await readLog();
    expect(entries.map((e) => e.post_id).sort()).toEqual(ids);
    expect((await fs.readdir(CONTENT_ROOT)).filter((f) => f.endsWith(".tmp"))).toEqual([]);
  });

  it("concurrent upserts to one post keep every field each call set", async () => {
    const post_id = `${DAILY_DATE}-linkedin`;
    await Promise.all([
      upsertLogEntry({ post_id, platform: "linkedin", reach: 10 }),
      upsertLogEntry({ post_id, platform: "linkedin", followers: 20 }),
      upsertLogEntry({ post_id, platform: "linkedin", minutes: 30 }),
    ]);
    const [entry] = await readLog();
    expect(entry).toMatchObject({ reach: 10, followers: 20, minutes: 30 });
  });

  it("preserves user notes, headings, prose, and extra columns across upsert and reset", async () => {
    const handEdited = [
      "# My Log Heading",
      "",
      "Intro prose before the table.",
      "",
      "| date | post_id | platform | topic | format | length | variant | minutes | edit_rating | reach | followers | notes | campaign |",
      "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
      `| ${DAILY_DATE} | ${DAILY_DATE}-linkedin | linkedin | AI | text | medium | 1 | 10 | as-is | 500 | 5 | Winner hook | Launch |`,
      "",
      "## Trailing Notes",
      "Keep this note verbatim.",
      "",
    ].join("\n");
    await fs.writeFile(LOG_ABS, handEdited, "utf8");

    await upsertLogEntry({ post_id: `${DAILY_DATE}-linkedin`, reach: 1200 });
    const afterUpsert = await fs.readFile(LOG_ABS, "utf8");
    expect(afterUpsert).toContain("# My Log Heading");
    expect(afterUpsert).toContain("Intro prose before the table.");
    expect(afterUpsert).toContain("## Trailing Notes\nKeep this note verbatim.");
    expect(afterUpsert).toContain("| Winner hook | Launch |");
    expect(afterUpsert).toContain("| 1200 | 5 | Winner hook | Launch |");

    await resetLog();
    const afterReset = await fs.readFile(LOG_ABS, "utf8");
    expect(afterReset).toContain("# My Log Heading");
    expect(afterReset).toContain("Intro prose before the table.");
    expect(afterReset).toContain("## Trailing Notes\nKeep this note verbatim.");
    expect(afterReset).toContain("|  |  |  |  | Winner hook | Launch |");
  });

  it("does not block saving other posts when one post file is unreadable, and reports it by name", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const brokenRel = `daily/${DAILY_DATE}/linkedin.md`;
      const brokenAbs = resolveContentPath(brokenRel);
      await fs.mkdir(path.dirname(brokenAbs), { recursive: true });
      await fs.writeFile(brokenAbs, "---\n: [unclosed yaml\n---\nBroken body\n", "utf8");

      await savePost({
        date: WEEK_DATE,
        platform: "linkedin",
        topic: "Healthy",
        angle: "Angle",
        model: "test/model",
        body: "Healthy post body",
        length: "short",
        humanised: false,
      });

      const saved = await upsertLogEntry({
        post_id: `${WEEK_DATE}-linkedin`,
        platform: "linkedin",
        reach: 420,
      });
      expect(saved.reach).toBe(420);
      expect(saved.topic).toBe("Healthy");

      const scan = await scanPostMetadata();
      expect(scan.posts.map((p) => p.post_id)).toContain(`${WEEK_DATE}-linkedin`);
      expect(scan.unreadable.map((u) => u.path)).toEqual([brokenRel]);
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining(brokenRel));

      const synced = await mergedLog();
      expect(synced.find((e) => e.post_id === `${WEEK_DATE}-linkedin`)?.reach).toBe(420);
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("reads old logs with legacy named ratings and old week row IDs without losing rows", async () => {
    const legacyLog = [
      "# Performance Log",
      "",
      `| ${LOG_COLUMNS.join(" | ")} |`,
      `| ${LOG_COLUMNS.map(() => "---").join(" | ")} |`,
      `| ${WEEK_DATE} | ${WEEK_DATE}-instagram | instagram | Product | carousel | medium | 1 | 8 | light | 640 | 11 |`,
      `| ${DAILY_DATE} | ${DAILY_DATE}-linkedin | linkedin | AI | text | short | 1 | 5 | as-is | 300 | 4 |`,
      `| 2099-07-10 | 2099-07-10-facebook | facebook | Ops | text | short | 1 | 12 | rewrite | 150 | 2 |`,
      "",
    ].join("\n");
    await fs.writeFile(LOG_ABS, legacyLog, "utf8");

    const parsed = await readLog();
    expect(parsed).toHaveLength(3);
    expect(parsed.find((e) => e.post_id === `${WEEK_DATE}-instagram`)?.edit_rating).toBe(3);
    expect(parsed.find((e) => e.post_id === `${DAILY_DATE}-linkedin`)?.edit_rating).toBe(5);
    expect(parsed.find((e) => e.post_id === "2099-07-10-facebook")?.edit_rating).toBe(1);

    await saveWeekPost({
      week: WEEK,
      date: WEEK_DATE,
      platform: "instagram",
      topic: "Product",
      angle: "Angle 2",
      format: "carousel",
      model: "test/model",
      body: "Week post body",
      length: "medium",
      humanised: true,
      editRating: 4,
    });

    const synced = await mergedLog();
    expect(synced).toHaveLength(3);
    const weekRow = synced.find((e) => e.post_id === `${WEEK}-${WEEK_DATE}-instagram`);
    expect(weekRow).toMatchObject({
      date: WEEK_DATE,
      platform: "instagram",
      edit_rating: 4,
      reach: 640,
      followers: 11,
      minutes: 8,
    });
  });

  it("prefers the post file's own edit_rating over a stale log rating when merging", async () => {
    await saveWeekPost({
      week: WEEK,
      date: WEEK_DATE,
      platform: "linkedin",
      topic: "Strategy",
      angle: "Angle",
      model: "test/model",
      body: "Post body",
      length: "short",
      humanised: false,
      editRating: 4,
    });

    await upsertLogEntry({
      post_id: `${WEEK}-${WEEK_DATE}-linkedin`,
      platform: "linkedin",
      edit_rating: 1,
      reach: 500,
    });

    const synced = await mergedLog();
    const row = synced.find((e) => e.post_id === `${WEEK}-${WEEK_DATE}-linkedin`);
    expect(row?.edit_rating).toBe(4);
    expect(row?.reach).toBe(500);
  });
});
