import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../../lib/pipeline/week", () => ({
  regenerateWeekPost: vi.fn(async (week: string, date: string, channel: string) => ({
    week,
    date,
    platform: channel,
    path: `weeks/${week}/days/${date}/${channel}.md`,
    passed: true,
    hard: [],
    soft: [],
    humanised: true,
    model: "openrouter/test",
    attempts: ["openrouter/test"],
    notes: [],
  })),
}));

import { NotFoundError } from "../../../../lib/http/errors";
import { regenerateWeekPost } from "../../../../lib/pipeline/week";
import { POST } from "./route";

const req = (body: unknown, headers: Record<string, string> = { host: "localhost:3000" }) =>
  new Request("http://localhost:3000/api/week/regenerate", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });

const good = {
  week: "2026-W48",
  date: "2026-11-23",
  channel: "linkedin",
  length: "short",
  feedback: "Tighten the opening hook",
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("POST /api/week/regenerate", () => {
  it("rejects non-local requests with 403", async () => {
    expect((await POST(req(good, { host: "evil.com" }))).status).toBe(403);
    expect(regenerateWeekPost).not.toHaveBeenCalled();
  });

  it("validates week, date, channel, length, and feedback", async () => {
    expect((await POST(req({ ...good, week: "../bad" }))).status).toBe(400);
    expect((await POST(req({ ...good, date: "2026-02-30" }))).status).toBe(400);
    expect((await POST(req({ ...good, date: "2026-11-30" }))).status).toBe(400);
    expect((await POST(req({ ...good, channel: "tiktok" }))).status).toBe(400);
    expect((await POST(req({ ...good, length: "huge" }))).status).toBe(400);
    expect((await POST(req({ ...good, feedback: 123 }))).status).toBe(400);
  });

  it("regenerates a single post for valid input", async () => {
    const res = await POST(req(good));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.result.date).toBe("2026-11-23");
    expect(json.result.platform).toBe("linkedin");
    expect(regenerateWeekPost).toHaveBeenCalledWith("2026-W48", "2026-11-23", "linkedin", {
      length: "short",
      feedback: "Tighten the opening hook",
      signal: expect.any(AbortSignal),
    });
  });

  it("returns 404 when pillar is missing and hides internal errors on 500", async () => {
    vi.mocked(regenerateWeekPost).mockRejectedValueOnce(new NotFoundError("no pillar"));
    expect((await POST(req(good))).status).toBe(404);

    vi.mocked(regenerateWeekPost).mockRejectedValueOnce(new Error("C:\\secret\\key"));
    const errRes = await POST(req(good));
    expect(errRes.status).toBe(500);
    expect(JSON.stringify(await errRes.json())).not.toContain("secret");
  });
});
