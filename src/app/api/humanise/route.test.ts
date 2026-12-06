import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotFoundError, ValidationError } from "../../../lib/pipeline/daily-actions";

vi.mock("../../../lib/pipeline/daily-actions", async () => {
  const actual = await vi.importActual<typeof import("../../../lib/pipeline/daily-actions")>(
    "../../../lib/pipeline/daily-actions",
  );
  return {
    ...actual,
    humaniseText: vi.fn(),
  };
});

import { humaniseText } from "../../../lib/pipeline/daily-actions";
import { POST } from "./route";

const mHumanise = vi.mocked(humaniseText);
const req = (body: unknown, headers: Record<string, string> = { host: "127.0.0.1:3000" }) =>
  new Request("http://127.0.0.1:3000/api/humanise", {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

beforeEach(() => mHumanise.mockReset());

describe("POST /api/humanise", () => {
  it("rejects non-local requests", async () => {
    expect((await POST(req({ text: "hello" }, { host: "evil.com" }))).status).toBe(403);
    expect(mHumanise).not.toHaveBeenCalled();
  });

  it("rejects bad JSON and validation errors", async () => {
    expect((await POST(req("not json"))).status).toBe(400);
    mHumanise.mockRejectedValueOnce(new ValidationError("text is required"));
    expect((await POST(req({ text: "" }))).status).toBe(400);
  });

  it("returns skipped payload when switch is off", async () => {
    mHumanise.mockResolvedValueOnce({ skipped: true, reason: "Humanise is off." });
    const res = await POST(req({ text: "Some text 42." }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ skipped: true, reason: "Humanise is off." });
  });

  it("returns rewrite payload and hides internal error details", async () => {
    mHumanise.mockResolvedValueOnce({
      skipped: false,
      keptNumbers: true,
      before: "A 42",
      rewrite: "B 42",
      changes: ["c1"],
    });
    const res = await POST(req({ text: "A 42" }));
    expect(res.status).toBe(200);
    expect((await res.json()).rewrite).toBe("B 42");

    mHumanise.mockRejectedValueOnce(new NotFoundError("Post not found."));
    expect((await POST(req({ text: "A", date: "2099-05-10", platform: "linkedin" }))).status).toBe(404);

    mHumanise.mockRejectedValueOnce(new Error("secret-stack-token"));
    const errRes = await POST(req({ text: "A" }));
    expect(errRes.status).toBe(500);
    expect(JSON.stringify(await errRes.json())).not.toContain("secret-stack-token");
  });

  it("rejects text too long to send to the model without calling it", async () => {
    const res = await POST(req({ text: "a".repeat(10_001) }));
    expect(res.status).toBe(400);
    expect(mHumanise).not.toHaveBeenCalled();
  });
});
