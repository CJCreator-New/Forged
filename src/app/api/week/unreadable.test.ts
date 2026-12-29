import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../lib/gateway", () => ({ callModel: vi.fn(), callJson: vi.fn() }));

import { callJson, callModel } from "../../../lib/gateway";
import { exportWeekZip } from "../../../lib/export";
import { getWeekDates, saveBrief, savePillar, saveWeekPost } from "../../../lib/store/weeks";
import { DELETE as PERF_DELETE, GET as PERF_GET, POST as PERF_POST } from "../perf/route";
import { POST as EXPORT_POST } from "../export/post/route";
import { POST as EXPORT_WEEK } from "../export/[week]/route";
import { POST as REGENERATE } from "./regenerate/route";
import { GET, PATCH, POST } from "./route";

const WEEK = "2099-W48";
const [DATE, DATE_2] = getWeekDates(WEEK);
const YAML_POST = `weeks/${WEEK}/days/${DATE}/linkedin.md`;
const ENUM_POST = `weeks/${WEEK}/days/${DATE}/instagram.md`;
const BRIEF = `weeks/${WEEK}/brief.md`;
const PILLAR = `weeks/${WEEK}/pillar.md`;
const BAD_YAML = "---\ntopic: Ops\nstatus: [draft\n---\n\nMy own words.\n";
const BAD_ENUM = "---\nstatus: banana\ntopic: Ops\n---\n\nMy own words.\n";

let root: string;
const file = (rel: string) => path.join(root, "content", rel);
const write = (rel: string, text: string) => {
  fs.mkdirSync(path.dirname(file(rel)), { recursive: true });
  fs.writeFileSync(file(rel), text);
};
const read = (rel: string) => fs.readFileSync(file(rel), "utf8");
const req = (url: string, method = "GET", body?: unknown) =>
  new Request(`http://localhost:3000${url}`, { method, headers: { host: "localhost:3000" }, ...(body ? { body: JSON.stringify(body) } : {}) });
const target = (platform: string) => ({ week: WEEK, date: DATE, platform });

const UNREADABLE = [
  { path: YAML_POST, error: expect.stringMatching(/^YAML error on line \d: [^\n]+\.$/) },
  { path: ENUM_POST, error: expect.stringMatching(/^status: Invalid enum value\..*received 'banana'$/) },
];

beforeEach(async () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "postline-unreadable-"));
  fs.cpSync(path.resolve("config"), path.join(root, "config"), { recursive: true });
  fs.mkdirSync(path.join(root, "content"));
  vi.spyOn(process, "cwd").mockReturnValue(root);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.mocked(callModel).mockReset().mockResolvedValue({ text: "A plain model answer.", model: "test", attempts: ["test"] } as never);
  vi.mocked(callJson).mockReset().mockRejectedValue(new Error("no json"));
  await saveBrief(WEEK, { goal: "Grow" });
  await savePillar(WEEK, "Pillar text.");
  await saveWeekPost({ week: WEEK, date: DATE_2, platform: "facebook", topic: "Ops", angle: "A", model: "m", body: "A healthy post.", length: "short", humanised: false });
  write(YAML_POST, BAD_YAML);
  write(ENUM_POST, BAD_ENUM);
});

afterEach(() => {
  expect(read(YAML_POST)).toBe(BAD_YAML);
  expect(read(ENUM_POST)).toBe(BAD_ENUM);
  vi.restoreAllMocks();
  fs.rmSync(root, { recursive: true, force: true });
});

describe("unreadable week files", () => {
  it("GET /api/week still loads the other posts and names each broken file", async () => {
    const res = await GET(req(`/api/week?week=${WEEK}`));
    expect(res.status).toBe(200);
    const text = await res.text();
    const state = JSON.parse(text);
    expect(state.unreadable).toEqual(UNREADABLE);
    expect(state.brief.data.goal).toBe("Grow");
    expect(state.days.flatMap((d: { posts: { body: string }[] }) => d.posts)).toHaveLength(1);
    expect(text).not.toContain(root);
  });

  it("keeps the week when brief.md, pillar.md or a deck is broken", async () => {
    write(BRIEF, BAD_YAML);
    write(PILLAR, "---\nmodel: 3\n---\nText\n");
    write(`weeks/${WEEK}/days/${DATE_2}/facebook-deck.json`, "{oops");
    fs.mkdirSync(file(`weeks/${WEEK}/days/${DATE_2}/linkedin.md`));
    const state = await (await GET(req(`/api/week?week=${WEEK}`))).json();
    expect(state).toMatchObject({ brief: null, pillar: null });
    expect(state.unreadable.map((u: { path: string }) => u.path)).toEqual([
      BRIEF,
      PILLAR,
      YAML_POST,
      ENUM_POST,
      `weeks/${WEEK}/days/${DATE_2}/linkedin.md`,
      `weeks/${WEEK}/days/${DATE_2}/facebook-deck.json`,
    ]);
    expect(JSON.stringify(state.unreadable)).not.toContain(root);
  });

  it("week export leaves the broken files out and says so", async () => {
    const res = await EXPORT_WEEK(req(`/api/export/${WEEK}`, "POST"), { params: Promise.resolve({ week: WEEK }) });
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Postline-Unreadable-Files")).toBe("2");

    const strict = await EXPORT_WEEK(req(`/api/export/${WEEK}?strict=1`, "POST"), { params: Promise.resolve({ week: WEEK }) });
    const { readme, exportedPosts, unreadable } = await exportWeekZip(WEEK);
    expect(exportedPosts).toHaveLength(1);
    expect(unreadable).toEqual(UNREADABLE);
    expect(readme).toContain(`content/${YAML_POST}`);
    expect(readme).toContain(`content/${ENUM_POST}`);

    expect(strict.status).toBe(422);
    expect((await strict.json()).error).toContain(YAML_POST);
  });

  it("refuses status changes, regenerate and single export with a message that names the file", async () => {
    for (const [rel, platform] of [[YAML_POST, "linkedin"], [ENUM_POST, "instagram"]]) {
      const replies = [
        await PATCH(req("/api/week", "PATCH", { ...target(platform), status: "reviewed" })),
        await REGENERATE(req("/api/week/regenerate", "POST", { week: WEEK, date: DATE, channel: platform })),
        await EXPORT_POST(req("/api/export/post", "POST", { week: WEEK, date: DATE, channel: platform, scope: "week" })),
      ];
      for (const res of replies) {
        expect(res.status).toBe(422);
        const { error } = await res.json();
        expect(error).toContain(`content/${rel}`);
        expect(error).not.toContain(root);
      }
    }
    expect(callModel).not.toHaveBeenCalled();
  });

  it("generating 21 posts skips the broken files and names them", async () => {
    const res = await POST(req("/api/week", "POST", { week: WEEK, action: "posts" }));
    const body = await res.json();
    expect(body.succeeded).toBe(19);
    expect(body.failures.map((f: { error: string }) => f.error)).toEqual([expect.stringContaining(YAML_POST), expect.stringContaining(ENUM_POST)]);
  });

  it("does not overwrite a file that breaks while the model is writing", async () => {
    const rel = `weeks/${WEEK}/days/${DATE_2}/facebook.md`;
    vi.mocked(callModel).mockImplementation(async () => {
      write(rel, BAD_ENUM);
      return { text: "A plain model answer.", model: "test", attempts: ["test"] } as never;
    });
    const res = await REGENERATE(req("/api/week/regenerate", "POST", { week: WEEK, date: DATE_2, channel: "facebook" }));
    expect(res.status).toBe(422);
    expect(read(rel)).toBe(BAD_ENUM);
  });

  it.each([BRIEF, PILLAR])("never overwrites a broken %s, before any model call", async (rel) => {
    write(rel, BAD_YAML);
    for (const res of [
      await POST(req("/api/week", "POST", { week: WEEK, action: "pillar", brief: { goal: "New" }, confirmReplace: true })),
      await POST(req("/api/week", "POST", { week: WEEK, action: "posts" })),
    ]) {
      expect(res.status).toBe(422);
      expect((await res.json()).error).toContain(`content/${rel}`);
    }
    if (rel === PILLAR) {
      const res = await PATCH(req("/api/week", "PATCH", { week: WEEK, pillar: "New text" }));
      expect(res.status).toBe(422);
    }
    expect(callModel).not.toHaveBeenCalled();
    expect(read(rel)).toBe(BAD_YAML);
  });

  it("every /api/perf reply lists the broken files", async () => {
    const replies = [
      await PERF_GET(req("/api/perf?sync=true")),
      await PERF_GET(req("/api/perf")),
      await PERF_POST(req("/api/perf", "POST", { post_id: `${DATE_2}-facebook`, date: DATE_2, platform: "facebook", reach: 5 })),
      await PERF_DELETE(req("/api/perf", "DELETE")),
    ];
    for (const res of replies) {
      expect(res.status).toBe(200);
      expect((await res.json()).unreadable).toEqual(UNREADABLE);
    }
  });
});
