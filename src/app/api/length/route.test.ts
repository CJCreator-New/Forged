import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotFoundError, ValidationError } from "../../../lib/pipeline/daily-actions";

vi.mock("../../../lib/pipeline/daily-actions", async () => {
  const actual = await vi.importActual<typeof import("../../../lib/pipeline/daily-actions")>(
    "../../../lib/pipeline/daily-actions",
  );
  return {
    ...actual,
    regenerateLength: vi.fn(),
  };
});

import { regenerateLength } from "../../../lib/pipeline/daily-actions";
import { POST } from "./route";

const mLen = vi.mocked(regenerateLength);
const req = (body: unknown, headers: Record<string, string> = { host: "127.0.0.1:3000" }) =>
  new Request("http://127.0.0.1:3000/api/length", {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

beforeEach(() => mLen.mockReset());

describe("POST /api/length", () => {
  it("rejects non-local requests", async () => {
    expect((await POST(req({ date: "2099-05-10", platform: "linkedin", length: "short" }, { host: "evil.com" }))).status).toBe(403);
    expect(mLen).not.toHaveBeenCalled();
  });

  it("rejects bad JSON, validation errors, and missing posts", async () => {
    expect((await POST(req("bad"))).status).toBe(400);

    mLen.mockRejectedValueOnce(new ValidationError("Length must be short, medium, standard, or long."));
    expect((await POST(req({ date: "2099-05-10", platform: "linkedin", length: "huge" }))).status).toBe(400);

    mLen.mockRejectedValueOnce(new NotFoundError("Post not found."));
    expect((await POST(req({ date: "2099-05-10", platform: "linkedin", length: "short" }))).status).toBe(404);
  });

  it("returns regenerated body, normalized length, previousPath, and lint", async () => {
    mLen.mockResolvedValueOnce({
      ok: true,
      length: "medium",
      body: "New medium body",
      previousPath: "daily/2099-05-10/raw/linkedin-prev-medium.md",
      lint: { hard: [], soft: [], passed: true },
    });

    const res = await POST(req({ date: "2099-05-10", platform: "linkedin", length: "standard" }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toMatchObject({
      ok: true,
      length: "medium",
      body: "New medium body",
      previousPath: "daily/2099-05-10/raw/linkedin-prev-medium.md",
    });
  });

  it("hides internal error messages", async () => {
    mLen.mockRejectedValueOnce(new Error("internal-secret-err"));
    const res = await POST(req({ date: "2099-05-10", platform: "linkedin", length: "short" }));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("internal-secret-err");
  });

  it("rejects topic, angle or pillar too long to send to the model without calling it", async () => {
    const base = { date: "2099-05-10", platform: "linkedin", length: "short" };
    for (const extra of [{ topic: "t".repeat(301) }, { angle: "a".repeat(1001) }, { pillar: "p".repeat(20_001) }]) {
      const res = await POST(req({ ...base, ...extra }));
      expect(res.status).toBe(400);
    }
    expect(mLen).not.toHaveBeenCalled();
  });
});
