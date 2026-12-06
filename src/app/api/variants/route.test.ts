import { beforeEach, describe, expect, it, vi } from "vitest";
import { ValidationError } from "../../../lib/pipeline/daily-actions";

vi.mock("../../../lib/pipeline/daily-actions", async () => {
  const actual = await vi.importActual<typeof import("../../../lib/pipeline/daily-actions")>(
    "../../../lib/pipeline/daily-actions",
  );
  return {
    ...actual,
    generateVariants: vi.fn(),
  };
});

import { generateVariants } from "../../../lib/pipeline/daily-actions";
import { POST } from "./route";

const mGen = vi.mocked(generateVariants);
const req = (body: unknown, headers: Record<string, string> = { host: "127.0.0.1:3000" }) =>
  new Request("http://127.0.0.1:3000/api/variants", {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

beforeEach(() => mGen.mockReset());

describe("POST /api/variants", () => {
  it("rejects non-local requests", async () => {
    expect((await POST(req({ body: "hello" }, { host: "evil.com" }))).status).toBe(403);
    expect(mGen).not.toHaveBeenCalled();
  });

  it("rejects bad JSON and validation errors", async () => {
    expect((await POST(req("bad"))).status).toBe(400);
    mGen.mockRejectedValueOnce(new ValidationError("body is required"));
    expect((await POST(req({ body: "" }))).status).toBe(400);
  });

  it("returns skipped when variants switch is off and variants when enabled", async () => {
    mGen.mockResolvedValueOnce({ skipped: true, reason: "Variants are off.", variants: [] });
    const offRes = await POST(req({ body: "Post 42." }));
    expect(offRes.status).toBe(200);
    expect(await offRes.json()).toEqual({ skipped: true, reason: "Variants are off.", variants: [] });

    mGen.mockResolvedValueOnce({
      skipped: false,
      variants: [{ variant_index: 1, hook: "H1", body: "Post 42.", lint: { hard: [], soft: [], passed: true } }],
    });
    const onRes = await POST(req({ body: "Post 42.", platform: "linkedin" }));
    expect(onRes.status).toBe(200);
    expect((await onRes.json()).variants).toHaveLength(1);
  });

  it("hides internal error messages", async () => {
    mGen.mockRejectedValueOnce(new Error("secret-api-failure"));
    const res = await POST(req({ body: "Post 42." }));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("secret-api-failure");
  });

  it("rejects body, topic or angle too long to send to the model without calling it", async () => {
    for (const extra of [{ body: "a".repeat(10_001) }, { topic: "t".repeat(301) }, { angle: "a".repeat(1001) }]) {
      const res = await POST(req({ body: "hello", ...extra }));
      expect(res.status).toBe(400);
    }
    expect(mGen).not.toHaveBeenCalled();
  });
});
