import { beforeEach, describe, expect, it, vi } from "vitest";

const flagState = vi.hoisted(() => ({ softWarnings: true }));

vi.mock("../../../lib/features/flags", () => ({
  trendMode: () => false,
  humanise: () => true,
  carouselRender: () => false,
  icons: () => false,
  theme: () => "clean-light",
  styling: () => ({ corner: "rounded", card: "flat", padding: "medium" }),
  logo: () => ({ enabled: false, corner: "top-right", size: "small", opacity: 1, all_slides: false }),
  variants: () => 2,
  length: () => "medium",
  performanceLoop: () => ({ enabled: true, min_posts: 20, min_group: 3 }),
  linterSoftWarnings: () => flagState.softWarnings,
}));

import { POST } from "./route";

const req = (body: unknown, headers: Record<string, string> = { host: "127.0.0.1:3000" }) =>
  new Request("http://127.0.0.1:3000/api/lint", {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

beforeEach(() => {
  flagState.softWarnings = true;
});

describe("POST /api/lint", () => {
  it("rejects non-local requests", async () => {
    expect((await POST(req({ platform: "linkedin", body: "hi" }, { host: "evil.com" }))).status).toBe(403);
  });

  it("rejects invalid payloads", async () => {
    expect((await POST(req("bad json"))).status).toBe(400);
    expect((await POST(req({ platform: "twitter", body: "hi" }))).status).toBe(400);
    expect((await POST(req({ platform: "linkedin", body: 123 }))).status).toBe(400);
    expect((await POST(req({ platform: "linkedin", body: "hi", length: "giant" }))).status).toBe(400);
  });

  it("lints hard and soft rules and normalizes standard length", async () => {
    const body = Array.from({ length: 65 }, (_, i) => `word${i}`).join(" ") + " \u2014 leverage.";
    const res = await POST(
      req({ platform: "facebook", body, length: "standard", reviewRequired: true }),
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.passed).toBe(false);
    expect(json.hard.map((i: { id: string }) => i.id)).toContain("H2");
    expect(json.soft.map((i: { id: string }) => i.id)).toContain("S1");
    expect(json.soft.map((i: { id: string }) => i.id)).toContain("S5");
  });

  it("omits soft warnings when linter_soft_warnings is off", async () => {
    flagState.softWarnings = false;
    const body = Array.from({ length: 65 }, (_, i) => `word${i}`).join(" ") + " leverage 42.";
    const res = await POST(req({ platform: "facebook", body, length: "medium", reviewRequired: true }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.passed).toBe(true);
    expect(json.soft).toEqual([]);
  });
});
