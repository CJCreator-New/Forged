import { afterEach, describe, expect, it, vi } from "vitest";
import { featureValue, loadStudioStatus } from "./use-studio-status";

afterEach(() => vi.unstubAllGlobals());

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });

function stub(map: Record<string, () => Promise<Response>>) {
  const f = vi.fn((url: string) => map[url]());
  vi.stubGlobal("fetch", f);
  return f;
}

describe("loadStudioStatus", () => {
  it("keeps each caller's request order", async () => {
    const ok = { "/api/voice": async () => json({}), "/api/week": async () => json({}), "/api/features": async () => json([]) };
    const nav = stub(ok);
    await loadStudioStatus("nav");
    expect(nav.mock.calls.map((c) => c[0])).toEqual(["/api/voice", "/api/features", "/api/week"]);
    const page = stub(ok);
    await loadStudioStatus("page");
    expect(page.mock.calls.map((c) => c[0])).toEqual(["/api/voice", "/api/week", "/api/features"]);
  });
  it("parses all three", async () => {
    stub({
      "/api/voice": async () => json({ exists: true }),
      "/api/week": async () => json({ weeks: ["2026-W49", "2026-W48"] }),
      "/api/features": async () => json([{ key: "theme", currentValue: "dark-tech" }]),
    });
    const s = await loadStudioStatus("page");
    expect(s.voiceReady).toBe(true);
    expect(s.weeks).toEqual(["2026-W49", "2026-W48"]);
    expect(featureValue(s.features, "theme")).toBe("dark-tech");
  });
  it("failed, unreachable or malformed answers give null, never throw", async () => {
    stub({
      "/api/voice": async () => json({ error: "x" }, 500),
      "/api/week": async () => Promise.reject(new TypeError("down")),
      "/api/features": async () => new Response("not json", { status: 200 }),
    });
    // An ok answer that is not JSON reads as an empty list, as both callers did before.
    expect(await loadStudioStatus("nav")).toEqual({ voiceReady: null, weeks: null, features: [] });
  });
  it("voice ok but no exists flag means not ready", async () => {
    stub({ "/api/voice": async () => json({}), "/api/week": async () => json({ weeks: "x" }), "/api/features": async () => json({}) });
    expect(await loadStudioStatus("nav")).toEqual({ voiceReady: false, weeks: null, features: null });
  });
});
