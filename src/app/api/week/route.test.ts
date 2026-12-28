import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../lib/pipeline/week", () => ({
  generateWeekPillar: vi.fn(async (week: string) => ({
    week,
    briefPath: `weeks/${week}/brief.md`,
    pillarPath: `weeks/${week}/pillar.md`,
    pillar: "Generated pillar",
    model: "openrouter/test",
    attempts: ["openrouter/test"],
    notes: [],
  })),
  generateWeekPosts: vi.fn(async (week: string) => ({
    week,
    total: 21,
    succeeded: 21,
    failed: 0,
    results: Array.from({ length: 21 }, (_, i) => ({
      week,
      date: "2026-11-23",
      platform: (["linkedin", "instagram", "facebook"] as const)[i % 3],
      path: `weeks/${week}/days/2026-11-23/linkedin.md`,
      passed: true,
      hard: [],
      soft: [],
      humanised: true,
      model: "openrouter/test",
      attempts: ["openrouter/test"],
      notes: [],
    })),
  })),
}));

vi.mock("../../../lib/store/weeks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../lib/store/weeks")>();
  return {
    ...actual,
    listWeeks: vi.fn(async () => ["2026-W48", "2026-W47"]),
    readWeekState: vi.fn(async (week: string) => ({
      week,
      brief: { path: `weeks/${week}/brief.md`, data: { goal: "Test" }, body: "Brief" },
      pillar: { path: `weeks/${week}/pillar.md`, data: {}, body: "Pillar" },
      days: [],
    })),
    updatePillarBody: vi.fn(async (week: string) => `weeks/${week}/pillar.md`),
    updateWeekPost: vi.fn(async (week: string, date: string, platform: string, patch: Record<string, unknown>) => ({
      path: `weeks/${week}/days/${date}/${platform}.md`,
      data: { status: patch.status ?? "draft", review_required: patch.review_required ?? false, edit_rating: patch.edit_rating ?? null },
      body: "Post body",
    })),
  };
});

import { NotFoundError } from "../../../lib/http/errors";
import { generateWeekPillar, generateWeekPosts } from "../../../lib/pipeline/week";
import { listWeeks, readWeekState, updatePillarBody, updateWeekPost } from "../../../lib/store/weeks";
import { GET, PATCH, POST } from "./route";

const localHeaders = { host: "localhost:3000" };

const getReq = (query = "", headers: Record<string, string> = localHeaders) =>
  new Request(`http://localhost:3000/api/week${query}`, { method: "GET", headers });

const postReq = (body: unknown, headers: Record<string, string> = localHeaders) =>
  new Request("http://localhost:3000/api/week", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });

const patchReq = (body: unknown, headers: Record<string, string> = localHeaders) =>
  new Request("http://localhost:3000/api/week", {
    method: "PATCH",
    headers,
    body: JSON.stringify(body),
  });

beforeEach(() => {
  vi.clearAllMocks();
});

describe("/api/week", () => {
  it("rejects non-local requests with 403 on GET, POST, PATCH", async () => {
    expect((await GET(getReq("", { host: "evil.com" }))).status).toBe(403);
    expect((await POST(postReq({ week: "2026-W48", brief: "g" }, { host: "evil.com" }))).status).toBe(403);
    expect((await PATCH(patchReq({ week: "2026-W48", pillar: "p" }, { host: "127.0.0.1:3000", "x-forwarded-for": "8.8.8.8" }))).status).toBe(403);
    expect(listWeeks).not.toHaveBeenCalled();
    expect(generateWeekPillar).not.toHaveBeenCalled();
  });

  it("GET lists weeks or reads a specific week state", async () => {
    const listRes = await GET(getReq());
    expect(listRes.status).toBe(200);
    expect(await listRes.json()).toEqual({ weeks: ["2026-W48", "2026-W47"] });

    const stateRes = await GET(getReq("?week=2026-W48"));
    expect(stateRes.status).toBe(200);
    expect((await stateRes.json()).week).toBe("2026-W48");
    expect(readWeekState).toHaveBeenCalledWith("2026-W48");

    expect((await GET(getReq("?week=../bad"))).status).toBe(400);
  });

  it("POST generates all (pillar + 21 posts) or step-by-step", async () => {
    const allRes = await POST(postReq({ week: "2026-W48", brief: { goal: "Ops guide" } }));
    expect(allRes.status).toBe(200);
    const allJson = await allRes.json();
    expect(allJson.ok).toBe(true);
    expect(allJson.posts.total).toBe(21);
    expect(generateWeekPillar).toHaveBeenCalledOnce();
    expect(generateWeekPosts).toHaveBeenCalledOnce();

    vi.clearAllMocks();
    const pillarRes = await POST(postReq({ week: "2026-W48", action: "pillar", brief: "Goal" }));
    expect(pillarRes.status).toBe(200);
    expect(generateWeekPillar).toHaveBeenCalledOnce();
    expect(generateWeekPosts).not.toHaveBeenCalled();

    vi.clearAllMocks();
    const postsRes = await POST(postReq({ week: "2026-W48", action: "posts" }));
    expect(postsRes.status).toBe(200);
    expect(generateWeekPillar).not.toHaveBeenCalled();
    expect(generateWeekPosts).toHaveBeenCalledOnce();
  });

  it("POST validates inputs and maps missing pillar to 404 and errors to 500 safely", async () => {
    expect((await POST(postReq({ week: "bad", brief: "g" }))).status).toBe(400);
    expect((await POST(postReq({ week: "2026-W48", brief: "" }))).status).toBe(400);
    expect((await POST(postReq({ week: "2026-W48", action: "nope", brief: "g" }))).status).toBe(400);
    expect((await POST(postReq({ week: "2026-W48", brief: { goal: "g", format: "video" } }))).status).toBe(400);
    expect((await POST(postReq({ week: "2026-W48", brief: "g", concurrency: 1.5 }))).status).toBe(400);
    expect((await POST(postReq({ week: "2026-W48", brief: "g", dayFormats: { "2026-11-23": "video" } }))).status).toBe(400);
    expect((await POST(postReq({ week: "2026-W48", brief: "g", dayFormats: { "2026-11-30": "carousel" } }))).status).toBe(400);
    expect((await POST(postReq({ week: "2026-W48", brief: "g", dayAngles: { "2026-11-23": 123 } }))).status).toBe(400);

    vi.mocked(generateWeekPosts).mockRejectedValueOnce(new NotFoundError("missing"));
    expect((await POST(postReq({ week: "2026-W48", action: "posts" }))).status).toBe(404);

    vi.mocked(generateWeekPillar).mockRejectedValueOnce(new Error("C:\\secret\\path"));
    const errRes = await POST(postReq({ week: "2026-W48", brief: "Goal" }));
    expect(errRes.status).toBe(500);
    expect(JSON.stringify(await errRes.json())).not.toContain("secret");
  });

  it("PATCH updates pillar.md or post frontmatter", async () => {
    const pRes = await PATCH(patchReq({ week: "2026-W48", pillar: "Edited pillar text" }));
    expect(pRes.status).toBe(200);
    expect(updatePillarBody).toHaveBeenCalledWith("2026-W48", "Edited pillar text");

    const postRes = await PATCH(
      patchReq({
        week: "2026-W48",
        date: "2026-11-23",
        channel: "linkedin",
        status: "reviewed",
        review_required: true,
        edit_rating: "as-is",
      }),
    );
    expect(postRes.status).toBe(200);
    expect(updateWeekPost).toHaveBeenCalledWith("2026-W48", "2026-11-23", "linkedin", {
      status: "reviewed",
      review_required: true,
      edit_rating: "as-is",
    });

    expect((await PATCH(patchReq({ week: "2026-W48", pillar: "   " }))).status).toBe(400);
    expect((await PATCH(patchReq({ week: "2026-W48", date: "2026-11-23", channel: "linkedin", status: "bad" }))).status).toBe(400);
    expect((await PATCH(patchReq({ week: "2026-W48", date: "2026-11-30", channel: "linkedin", status: "reviewed" }))).status).toBe(400);
    expect((await PATCH(patchReq({ week: "2026-W48" }))).status).toBe(400);
  });

  it("rejects brief, angle, pillar and body text too long for the model", async () => {
    const week = "2026-W48";
    const tooLong = [
      { week, brief: "g".repeat(1001) },
      { week, brief: { goal: "g".repeat(1001) } },
      { week, brief: { goal: "g", audience: "a".repeat(301) } },
      { week, brief: { goal: "g", cta: "c".repeat(301) } },
      { week, brief: { goal: "g", topic: "t".repeat(301) } },
      { week, brief: { goal: "g", angle: "a".repeat(1001) } },
      { week, brief: { goal: "g", link: "l".repeat(501) } },
      { week, brief: { goal: "g", key_points: "k".repeat(2001) } },
      { week, brief: { goal: "g", key_points: Array.from({ length: 3 }, () => "k".repeat(700)) } },
      { week, brief: "g", dayAngles: { "2026-11-23": "a".repeat(1001) } },
    ];
    for (const body of tooLong) expect((await POST(postReq(body))).status, JSON.stringify(body).slice(0, 80)).toBe(400);
    expect(generateWeekPillar).not.toHaveBeenCalled();
    expect(generateWeekPosts).not.toHaveBeenCalled();

    expect((await PATCH(patchReq({ week, pillar: "p".repeat(20_001) }))).status).toBe(400);
    expect((await PATCH(patchReq({ week, date: "2026-11-23", channel: "linkedin", body: "b".repeat(10_001) }))).status).toBe(400);
    expect(updatePillarBody).not.toHaveBeenCalled();
    expect(updateWeekPost).not.toHaveBeenCalled();
  });

  it("passes request.signal through and returns 499 when already aborted", async () => {
    const ac = new AbortController();
    const res = await POST(
      new Request("http://localhost:3000/api/week", {
        method: "POST",
        headers: localHeaders,
        body: JSON.stringify({ week: "2026-W48", action: "posts" }),
        signal: ac.signal,
      }),
    );
    expect(res.status).toBe(200);
    expect(vi.mocked(generateWeekPosts).mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);

    vi.clearAllMocks();
    const aborted = new AbortController();
    aborted.abort();
    const cancelRes = await POST(
      new Request("http://localhost:3000/api/week", {
        method: "POST",
        headers: localHeaders,
        body: JSON.stringify({ week: "2026-W48", action: "posts" }),
        signal: aborted.signal,
      }),
    );
    expect(cancelRes.status).toBe(499);
    expect(generateWeekPosts).not.toHaveBeenCalled();
  });
});
