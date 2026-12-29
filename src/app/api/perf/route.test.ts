import { existsSync, mkdirSync, promises as fs, rmSync } from "node:fs";
import path from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const tmpState = vi.hoisted(() => ({ dir: "" }));

vi.mock("../../../lib/store/paths", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../lib/store/paths")>();
  const fsSync = await import("node:fs");
  const osMod = await import("node:os");
  const pathMod = await import("node:path");
  tmpState.dir = fsSync.mkdtempSync(pathMod.join(osMod.tmpdir(), "postline-perf-api-"));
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

import { CONTENT_ROOT, resolveContentPath } from "../../../lib/store/paths";
import { LOG_FILE, upsertLogEntry } from "../../../lib/store/log";
import { updateDailyPostMeta } from "../../../lib/pipeline/daily-actions";
import { savePost } from "../../../lib/store/posts";
import { readWeekPost, saveWeekPost, saveWeekPostUnless, updateWeekPost } from "../../../lib/store/weeks";
import { FEATURE_DEFAULTS } from "../../../lib/features/defaults";
import * as flags from "../../../lib/features/flags";
import { DELETE, GET, POST } from "./route";

const LOG_ABS = path.join(CONTENT_ROOT, LOG_FILE);
const DAILY_DATE = "2099-08-10";
const WEEK = "2099-W33";
const WEEK_DATE = "2099-08-11";

function localReq(method: string, body?: unknown, query = ""): Request {
  return new Request(`http://127.0.0.1:3000/api/perf${query}`, {
    method,
    headers: { host: "127.0.0.1:3000" },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
}

function remoteReq(method: string): Request {
  return new Request("http://127.0.0.1:3000/api/perf", {
    method,
    headers: { host: "evil.com", "x-forwarded-for": "8.8.8.8" },
  });
}

beforeEach(async () => {
  mkdirSync(tmpState.dir, { recursive: true });
  await fs.rm(LOG_ABS, { force: true });
  vi.spyOn(flags, "performanceLoop").mockReturnValue(FEATURE_DEFAULTS.performance_loop);
});

afterEach(async () => {
  vi.restoreAllMocks();
  await fs.rm(LOG_ABS, { force: true });
  await fs.rm(resolveContentPath(`daily/${DAILY_DATE}`), { recursive: true, force: true });
  await fs.rm(resolveContentPath(`daily/${WEEK_DATE}`), { recursive: true, force: true });
  await fs.rm(resolveContentPath(`weeks/${WEEK}`), { recursive: true, force: true });
});

afterAll(() => {
  rmSync(tmpState.dir, { recursive: true, force: true });
});

describe("/api/perf", () => {
  it("rejects non-local requests with 403 on GET, POST, and DELETE", async () => {
    expect((await GET(remoteReq("GET"))).status).toBe(403);
    expect((await POST(remoteReq("POST"))).status).toBe(403);
    expect((await DELETE(remoteReq("DELETE"))).status).toBe(403);
  });

  it("GET returns inactive below 20 posts and active at 20 posts with zero network calls", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    for (let i = 0; i < 19; i++) {
      const day = String(i + 1).padStart(2, "0");
      await upsertLogEntry({
        date: `2099-01-${day}`,
        post_id: `2099-01-${day}-linkedin`,
        platform: "linkedin",
        topic: "AI",
        format: "carousel",
        reach: 1200,
      });
    }

    const res19 = await GET(localReq("GET"));
    expect(res19.status).toBe(200);
    const json19 = await res19.json();
    expect(json19).toMatchObject({
      active: false,
      loggedCount: 19,
      threshold: 20,
      needed: 1,
      ranked: [],
      enabled: true,
    });
    expect(json19.entries).toHaveLength(19);

    await upsertLogEntry({
      date: "2099-01-20",
      post_id: "2099-01-20-linkedin",
      platform: "linkedin",
      topic: "AI",
      format: "carousel",
      reach: 1200,
    });

    const res20 = await GET(localReq("GET"));
    expect(res20.status).toBe(200);
    const json20 = await res20.json();
    expect(json20.active).toBe(true);
    expect(json20.loggedCount).toBe(20);
    expect(json20.ranked).toHaveLength(1);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("GET respects performanceLoop().enabled === false", async () => {
    vi.spyOn(flags, "performanceLoop").mockReturnValue({
      enabled: false,
      min_posts: 20,
      min_group: 3,
    });

    for (let i = 0; i < 20; i++) {
      const day = String(i + 1).padStart(2, "0");
      await upsertLogEntry({
        date: `2099-01-${day}`,
        post_id: `2099-01-${day}-linkedin`,
        platform: "linkedin",
        topic: "AI",
        format: "text",
        reach: 1000,
      });
    }

    const res = await GET(localReq("GET"));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.enabled).toBe(false);
    expect(json.active).toBe(false);
    expect(json.ranked).toEqual([]);
  });

  it("POST logs metrics into content/log.md and rejects invalid payloads", async () => {
    expect((await POST(localReq("POST", "not-json"))).status).toBe(400);
    expect((await POST(localReq("POST", {}))).status).toBe(400);
    expect((await POST(localReq("POST", { post_id: "2099-01-01-linkedin", reach: -5 }))).status).toBe(400);

    const res = await POST(
      localReq("POST", {
        date: DAILY_DATE,
        platform: "linkedin",
        topic: "AI",
        format: "carousel",
        edit_rating: 4,
        reach: 1500,
        followers: 30,
      }),
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.entry).toMatchObject({
      date: DAILY_DATE,
      post_id: `${DAILY_DATE}-linkedin`,
      platform: "linkedin",
      topic: "AI",
      format: "carousel",
      edit_rating: 4,
      reach: 1500,
      followers: 30,
    });
  });

  it("POST returns the store's input message as 400", async () => {
    const res = await POST(localReq("POST", { post_id: "custom-id", platform: "linkedin" }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("date is required when it cannot be inferred from post_id or content.");
  });

  it("file errors become a generic 500 that never leaks a path", async () => {
    rmSync(LOG_ABS, { force: true });
    mkdirSync(LOG_ABS, { recursive: true });
    try {
      const cases: [Promise<Response>, string][] = [
        [GET(localReq("GET")), "Could not read the performance log."],
        [POST(localReq("POST", { date: DAILY_DATE, platform: "linkedin", reach: 1 })), "Could not update the performance log."],
        [DELETE(localReq("DELETE")), "Could not reset the performance log."],
      ];
      for (const [pending, message] of cases) {
        const res = await pending;
        expect(res.status).toBe(500);
        const text = await res.text();
        expect(JSON.parse(text)).toEqual({ error: message });
        expect(text).not.toContain(CONTENT_ROOT);
      }
    } finally {
      rmSync(LOG_ABS, { recursive: true, force: true });
    }
  });

  it("DELETE clears content/log.md metrics while preserving content/daily/ and content/weeks/", async () => {
    const dailyRel = await savePost({
      date: DAILY_DATE,
      platform: "linkedin",
      topic: "AI",
      angle: "Angle",
      model: "test/model",
      body: "Daily body preserved",
      length: "medium",
      humanised: false,
    });
    const weekRel = await saveWeekPost({
      week: WEEK,
      date: WEEK_DATE,
      platform: "instagram",
      topic: "AI",
      angle: "Angle",
      model: "test/model",
      body: "Week body preserved",
      length: "medium",
      humanised: false,
    });

    await POST(
      localReq("POST", {
        post_id: `${DAILY_DATE}-linkedin`,
        reach: 2400,
        followers: 80,
        edit_rating: "as-is",
      }),
    );

    const delRes = await DELETE(localReq("DELETE"));
    expect(delRes.status).toBe(200);
    const delJson = await delRes.json();
    expect(delJson.ok).toBe(true);
    expect(delJson.entries[0]).toMatchObject({
      post_id: `${DAILY_DATE}-linkedin`,
      reach: null,
      followers: null,
      edit_rating: null,
      minutes: null,
    });

    const getRes = await GET(localReq("GET"));
    const getJson = await getRes.json();
    expect(getJson.loggedCount).toBe(0);
    expect(getJson.active).toBe(false);

    expect(existsSync(resolveContentPath(dailyRel))).toBe(true);
    expect(existsSync(resolveContentPath(weekRel))).toBe(true);
  });

  it("GET /api/perf?sync=true aggregates posts from content/daily/ and content/weeks/", async () => {
    await savePost({
      date: DAILY_DATE,
      platform: "linkedin",
      topic: "AI",
      angle: "Angle 1",
      model: "test/model",
      body: "Daily post",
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
      body: "Week post",
      length: "long",
      humanised: false,
    });

    const res = await GET(localReq("GET", undefined, "?sync=true"));
    expect(res.status).toBe(200);
    const json = await res.json();
    const ids = (json.entries as Array<{ post_id: string }>).map((e) => e.post_id);
    expect(ids).toContain(`${DAILY_DATE}-linkedin`);
    expect(ids).toContain(`${WEEK}-${WEEK_DATE}-instagram`);
    expect(json.loggedCount).toBe(0);
    expect(json.active).toBe(false);
  });

  it("GET never writes content/log.md, with or without sync", async () => {
    await savePost({
      date: DAILY_DATE,
      platform: "linkedin",
      topic: "AI",
      angle: "Angle 1",
      model: "test/model",
      body: "Daily post",
      length: "short",
      humanised: false,
    });
    const logPath = resolveContentPath(LOG_FILE);
    await fs.rm(logPath, { force: true });

    expect((await GET(localReq("GET", undefined, "?sync=true"))).status).toBe(200);
    expect((await GET(localReq("GET"))).status).toBe(200);
    expect(existsSync(logPath)).toBe(false);

    await upsertLogEntry({ post_id: `${DAILY_DATE}-linkedin`, reach: 10 });
    const before = await fs.readFile(logPath, "utf8");
    const { mtimeMs } = await fs.stat(logPath);
    expect((await GET(localReq("GET", undefined, "?sync=true"))).status).toBe(200);
    expect(await fs.readFile(logPath, "utf8")).toBe(before);
    expect((await fs.stat(logPath)).mtimeMs).toBe(mtimeMs);
  });
});

describe("/api/perf week post IDs", () => {
  const OLD_ID = `${WEEK_DATE}-linkedin`;
  const NEW_ID = `${WEEK}-${OLD_ID}`;
  const HEAD = [
    "| date | post_id | platform | topic | format | length | variant | minutes | edit_rating | reach | followers | notes |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ];
  const OLD_ROW = `| ${WEEK_DATE} | ${OLD_ID} | linkedin | AI | text | medium | 1 | 9 | light | 700 | 55 | Winner hook |`;
  const base = { date: WEEK_DATE, platform: "linkedin", topic: "AI", angle: "A", model: "test/model", body: "Body", length: "medium", humanised: false } as const;

  type Row = { post_id: string; reach: number | null; followers: number | null; minutes: number | null; edit_rating: number | null };
  const synced = async () => {
    const { entries } = (await (await GET(localReq("GET", undefined, "?sync=true"))).json()) as { entries: Row[] };
    return Object.fromEntries(entries.map((e) => [e.post_id, e]));
  };
  const save = async (post_id: string, fields: Record<string, unknown>) => {
    const res = await POST(localReq("POST", { post_id, date: WEEK_DATE, platform: "linkedin", ...fields }));
    expect(res.status).toBe(200);
  };
  const writeOldLog = () => fs.writeFile(LOG_ABS, [...HEAD, OLD_ROW, ""].join("\n"), "utf8");
  const readRaw = () => fs.readFile(LOG_ABS, "utf8");

  it("moves an old un-prefixed week row to the week ID on save and keeps its other values", async () => {
    await saveWeekPost({ ...base, week: WEEK });
    await writeOldLog();

    await save(NEW_ID, { reach: 800 });
    const raw = await readRaw();
    expect(raw).toContain(`| ${NEW_ID} | linkedin | AI | text | medium | 1 | 9 | 3 | 800 | 55 | Winner hook |`);
    expect(raw).not.toContain(`| ${OLD_ID} |`);
    expect(Object.keys(await synced())).toEqual([NEW_ID]);

    await save(NEW_ID, { reach: null });
    expect((await synced())[NEW_ID]).toMatchObject({ reach: null, followers: 55, minutes: 9, edit_rating: 3 });
  });

  it.each(["readable", "unreadable"])("leaves an old row with a %s daily post on the same date and channel", async (kind) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await saveWeekPost({ ...base, week: WEEK });
    const daily = await savePost(base);
    if (kind === "unreadable") await fs.writeFile(resolveContentPath(daily), "---\n: [unclosed\n---\nBody\n", "utf8");
    await writeOldLog();

    expect((await synced())[NEW_ID]).toMatchObject({ reach: null, followers: null });
    await save(NEW_ID, { reach: 800 });
    expect(await readRaw()).toContain(OLD_ROW.replace("light", "3"));
    const rows = await synced();
    expect(rows[OLD_ID]).toMatchObject({ reach: 700, followers: 55 });
    expect(rows[NEW_ID]).toMatchObject({ reach: 800, followers: null });
  });

  it.each([
    [OLD_ID, NEW_ID],
    [NEW_ID, OLD_ID],
  ])("keeps daily and week reach apart when %s is saved first", async (first, second) => {
    await saveWeekPost({ ...base, week: WEEK });
    await savePost(base);
    await save(first, { reach: 100 });
    await save(second, { reach: 200 });
    const rows = await synced();
    expect(rows[first].reach).toBe(100);
    expect(rows[second].reach).toBe(200);
  });

  it("a cleared rating does not come back from the log, for week and daily posts", async () => {
    await saveWeekPost({ ...base, week: WEEK, editRating: 4 });
    await savePost(base);
    await updateDailyPostMeta({ date: WEEK_DATE, platform: "linkedin", edit_rating: 5 });
    await save(NEW_ID, { reach: 100 });
    await save(OLD_ID, { reach: 200 });
    expect((await readRaw()).match(/\| [45] \| [12]00 \|/g)).toHaveLength(2);

    await updateWeekPost(WEEK, WEEK_DATE, "linkedin", { edit_rating: null });
    await updateDailyPostMeta({ date: WEEK_DATE, platform: "linkedin", edit_rating: null });
    let rows = await synced();
    expect([rows[NEW_ID].edit_rating, rows[OLD_ID].edit_rating]).toEqual([null, null]);
    await saveWeekPostUnless({ ...base, week: WEEK, body: "Rewritten" }, new Set(), await readWeekPost(WEEK, WEEK_DATE, "linkedin"));
    expect((await synced())[NEW_ID].edit_rating).toBeNull();

    await save(NEW_ID, { reach: 150 });
    expect(await readRaw()).toMatch(/\|  \| 150 \|/);

    await updateWeekPost(WEEK, WEEK_DATE, "linkedin", { edit_rating: 2 });
    rows = await synced();
    expect(rows[NEW_ID].edit_rating).toBe(2);
  });

  it("keeps log ratings for posts with no file and for files that were never rated", async () => {
    await writeOldLog();
    expect((await synced())[OLD_ID].edit_rating).toBe(3);
    await saveWeekPost({ ...base, week: WEEK });
    expect((await synced())[NEW_ID].edit_rating).toBe(3);
  });
});
