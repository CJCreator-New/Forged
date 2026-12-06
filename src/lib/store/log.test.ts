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
  parseLogMarkdown,
  readLog,
  resetLog,
  mergedLog,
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
      edit_rating: "as-is",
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
        edit_rating: "as-is",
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
    expect(ids).toContain(`${WEEK_DATE}-instagram`);

    await upsertLogEntry({
      post_id: `${DAILY_DATE}-linkedin`,
      reach: 950,
      followers: 12,
    });

    const synced = await mergedLog();
    const dailyRow = synced.find((e) => e.post_id === `${DAILY_DATE}-linkedin`);
    const weekRow = synced.find((e) => e.post_id === `${WEEK_DATE}-instagram`);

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
      edit_rating: "light",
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

  it("returns empty list when markdown has no log table", () => {
    expect(parseLogMarkdown("# Nothing here\n\nJust text.")).toEqual([]);
  });

  it("parses comma-formatted numbers and reordered columns from manual edits", () => {
    const md = [
      "| post_id | reach | date | platform | topic | followers | format | length | variant | minutes | edit_rating |",
      "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
      "| 2099-07-14-linkedin | 1,200 | 2099-07-14 | linkedin | AI | 1,050 | carousel | medium | 1 | 12 | as-is |",
    ].join("\n");

    const parsed = parseLogMarkdown(md);
    expect(parsed).toEqual([
      {
        date: "2099-07-14",
        post_id: "2099-07-14-linkedin",
        platform: "linkedin",
        topic: "AI",
        format: "carousel",
        length: "medium",
        variant: 1,
        minutes: 12,
        edit_rating: "as-is",
        reach: 1200,
        followers: 1050,
      },
    ]);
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
});
