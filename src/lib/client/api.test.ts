import { afterEach, describe, expect, it, vi } from "vitest";
import { NETWORK_ERROR, apiJson, apiRaw, errorText, todayLocal } from "./api";

const ok = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

afterEach(() => vi.unstubAllGlobals());

describe("apiJson", () => {
  it("GETs and parses JSON", async () => {
    const f = vi.fn(async () => ok({ a: 1 }));
    vi.stubGlobal("fetch", f);
    expect(await apiJson("GET /api/voice")).toEqual({ ok: true, status: 200, data: { a: 1 } });
    expect(f).toHaveBeenCalledWith("/api/voice", { method: "GET" });
  });
  it("POSTs JSON with the header when a body is given", async () => {
    const f = vi.fn(async () => ok({}));
    vi.stubGlobal("fetch", f);
    await apiJson("POST /api/ideas", { body: { topic: "t" }, keepalive: true });
    expect(f).toHaveBeenCalledWith("/api/ideas", {
      method: "POST",
      body: '{"topic":"t"}',
      headers: { "Content-Type": "application/json" },
      keepalive: true,
    });
  });
  it("sends FormData as-is, with no JSON header", async () => {
    const f = vi.fn<(u: string, i: RequestInit) => Promise<Response>>(async () => ok({}));
    vi.stubGlobal("fetch", f);
    const form = new FormData();
    form.append("file", "x");
    await apiJson("POST /api/logo", { body: form });
    const init = f.mock.calls[0][1];
    expect(init.body).toBe(form);
    expect(init.headers).toBeUndefined();
  });
  it("passes an abort signal through", async () => {
    const f = vi.fn<(u: string, i: RequestInit) => Promise<Response>>(async () => ok({}));
    vi.stubGlobal("fetch", f);
    const c = new AbortController();
    await apiJson("GET /api/voice", { signal: c.signal });
    expect(f.mock.calls[0][1].signal).toBe(c.signal);
  });
  it("never throws: network failure gives status 0 and the configured message", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("down"))));
    expect(await apiJson("GET /api/voice")).toEqual({ ok: false, status: 0, data: { error: NETWORK_ERROR } });
    expect((await apiJson("GET /api/voice", { networkError: "Could not reach the app." })).data).toEqual({
      error: "Could not reach the app.",
    });
  });
  it("non-JSON bodies become {} and keep the status", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>", { status: 502 })));
    expect(await apiJson("GET /api/voice")).toEqual({ ok: false, status: 502, data: {} });
  });
  it("takes the method from the endpoint key and encodes the query", async () => {
    const f = vi.fn<(u: string, i: RequestInit) => Promise<Response>>(async () => ok({}));
    vi.stubGlobal("fetch", f);
    await apiJson("GET /api/icons", { query: { q: "a b&c" } });
    await apiJson("GET /api/pick", { query: { date: "2026-11-28", platform: "linkedin" } });
    await apiJson("GET /api/perf");
    await apiJson("DELETE /api/perf");
    expect(f.mock.calls.map(([u, i]) => `${i.method} ${u}`)).toEqual([
      "GET /api/icons?q=a%20b%26c",
      "GET /api/pick?date=2026-11-28&platform=linkedin",
      "GET /api/perf",
      "DELETE /api/perf",
    ]);
  });
});

describe("apiRaw", () => {
  it("returns the Response when ok", async () => {
    const r = new Response("zip-bytes", { status: 200 });
    vi.stubGlobal("fetch", vi.fn(async () => r));
    const out = await apiRaw("/api/export/x");
    expect(out.ok).toBe(true);
    expect(out.res).toBe(r);
  });
  it("parses the JSON error body when not ok", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ok({ error: "blocked", reasons: ["H1"] }, 409)));
    const out = await apiRaw("/api/export/x");
    expect(out).toMatchObject({ ok: false, status: 409, data: { error: "blocked", reasons: ["H1"] } });
  });
  it("never throws on network failure", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("x"))));
    expect(await apiRaw("/api/x", { networkError: "nope" })).toEqual({ ok: false, status: 0, res: null, data: { error: "nope" } });
  });
});

describe("errorText", () => {
  it("prefers error, ignores message, then the fallback", () => {
    expect(errorText({ error: "E", message: "M" }, "F")).toBe("E");
    expect(errorText({ message: "M" }, "F")).toBe("F");
    expect(errorText(null, "F")).toBe("F");
    expect(errorText({ error: "  " }, "F")).toBe("F");
  });
});

describe("todayLocal", () => {
  it("formats the local date with zero padding", () => {
    expect(todayLocal(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
});
