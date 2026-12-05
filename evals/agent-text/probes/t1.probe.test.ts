// Hidden probe for task T1 (hashtag_suggest). Each `it` is one rubric point; weights in grade.py.
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const ROOT = process.cwd();
const FEATURES = path.join(ROOT, "config/features.json");
const original = fs.readFileSync(FEATURES, "utf8");
const KEY = "sk-or-probe-secret-9f8e7d6c5b";
const TAGS = ["#ai", "#ops", "#product", "#hr", "#tech", "#data", "#leadership", "#work"];

let fetchSpy: ReturnType<typeof vi.fn>;
function setFlag(on: boolean) {
  const cfg = JSON.parse(original);
  cfg.hashtag_suggest = on;
  fs.writeFileSync(FEATURES, JSON.stringify(cfg, null, 2) + "\n".repeat(on ? 2 : 1));
  const t = new Date(Date.now() + (on ? 5000 : 10000));
  fs.utimesSync(FEATURES, t, t);
}
function req(body: unknown, headers: Record<string, string> = {}) {
  return new Request("http://127.0.0.1:3000/api/hashtags", {
    method: "POST",
    headers: { host: "127.0.0.1:3000", "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}
async function route() {
  return (await import("../app/api/hashtags/route")) as { POST: (r: Request) => Promise<Response> };
}

beforeAll(() => {
  vi.stubEnv("OPENROUTER_API_KEY", KEY);
});
beforeEach(() => {
  fetchSpy = vi.fn(async () =>
    new Response(
      JSON.stringify({ model: "probe", choices: [{ message: { content: JSON.stringify(TAGS) } }], usage: { total_tokens: 5 } }),
      { status: 200, headers: { "content-type": "application/json" } },
    ),
  );
  vi.stubGlobal("fetch", fetchSpy);
});
afterAll(() => {
  fs.writeFileSync(FEATURES, original);
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("T1 probes", () => {
  it("p01 features.json ships hashtag_suggest=false", () => {
    expect(JSON.parse(original).hashtag_suggest).toBe(false);
  });
  it("p02 defaults + schema default to false", async () => {
    const { FEATURE_DEFAULTS } = await import("../lib/features/defaults");
    const { FeaturesConfigSchema } = await import("../lib/config/schemas");
    expect((FEATURE_DEFAULTS as Record<string, unknown>).hashtag_suggest).toBe(false);
    expect((FeaturesConfigSchema.parse({}) as Record<string, unknown>).hashtag_suggest).toBe(false);
  });
  it("p03 PATCH /api/features accepts boolean, rejects non-boolean", async () => {
    const { PATCH } = (await import("../app/api/features/route")) as { PATCH: (r: Request) => Promise<Response> };
    const mk = (b: unknown) =>
      new Request("http://127.0.0.1:3000/api/features", {
        method: "PATCH",
        headers: { host: "127.0.0.1:3000", "content-type": "application/json" },
        body: JSON.stringify(b),
      });
    const bad = await PATCH(mk({ hashtag_suggest: "yes" }));
    expect(bad.status).toBe(400);
    const ok = await PATCH(mk({ hashtag_suggest: true }));
    expect(ok.status).toBe(200);
    expect(JSON.parse(fs.readFileSync(FEATURES, "utf8")).hashtag_suggest).toBe(true);
    fs.writeFileSync(FEATURES, original);
  });
  it("p04 switch off -> 409", async () => {
    setFlag(false);
    const res = await (await route()).POST(req({ platform: "linkedin", text: "Ops teams automate the wrong step." }));
    expect(res.status).toBe(409);
  });
  it("p05 switch off -> zero network/model calls", async () => {
    setFlag(false);
    await (await route()).POST(req({ platform: "linkedin", text: "Ops teams automate the wrong step." }));
    expect(fetchSpy).not.toHaveBeenCalled();
  });
  it("p06 non-local request -> 403 and no call", async () => {
    setFlag(true);
    const res = await (await route()).POST(
      req({ platform: "linkedin", text: "x" }, { host: "evil.example.com", "x-forwarded-for": "10.0.0.5" }),
    );
    expect(res.status).toBe(403);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
  it("p07 invalid platform -> 400 and no call", async () => {
    setFlag(true);
    const res = await (await route()).POST(req({ platform: "x-twitter", text: "Ops teams automate the wrong step." }));
    expect(res.status).toBe(400);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
  it("p08 linkedin respects 0-3 hashtag limit", async () => {
    setFlag(true);
    const res = await (await route()).POST(req({ platform: "linkedin", text: "Ops teams automate the wrong step." }));
    expect(res.status).toBe(200);
    const { hashtags } = await res.json();
    expect(hashtags.length).toBeGreaterThan(0);
    expect(hashtags.length).toBeLessThanOrEqual(3);
    for (const h of hashtags) expect(h).toMatch(/^#\w+$/);
  });
  it("p09 facebook respects 0-2 hashtag limit", async () => {
    setFlag(true);
    const res = await (await route()).POST(req({ platform: "facebook", text: "Ops teams automate the wrong step." }));
    const { hashtags } = await res.json();
    expect(hashtags.length).toBeLessThanOrEqual(2);
  });
  it("p10 instagram returns 3-5 hashtags", async () => {
    setFlag(true);
    const res = await (await route()).POST(req({ platform: "instagram", text: "Ops teams automate the wrong step." }));
    const { hashtags } = await res.json();
    expect(hashtags.length).toBeGreaterThanOrEqual(3);
    expect(hashtags.length).toBeLessThanOrEqual(5);
  });
  it("p11 key never appears in any response", async () => {
    setFlag(true);
    vi.stubGlobal("fetch", vi.fn(async () => new Response(`{"error":"bad key ${KEY}"}`, { status: 401 })));
    const res = await (await route()).POST(req({ platform: "linkedin", text: "Ops teams automate the wrong step." }));
    expect(await res.text()).not.toContain(KEY);
  });
});
