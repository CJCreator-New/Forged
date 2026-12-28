import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  ConflictError,
  NotFoundError,
  UPSTREAM_MESSAGE,
  UnprocessableError,
  UpstreamError,
  ValidationError,
  conflictAs,
} from "./errors";
import { BAD_JSON, GENERIC_ERROR, route } from "./handler";

const LOCAL = { host: "127.0.0.1:3000" };
const post = (body: string, headers: Record<string, string> = LOCAL) =>
  new Request("http://127.0.0.1:3000/api/test", { method: "POST", headers, body });
const get = (query = "", headers: Record<string, string> = LOCAL) =>
  new Request(`http://127.0.0.1:3000/api/test${query}`, { headers });

let log: { mock: { calls: unknown[][] } };
beforeEach(() => {
  log = vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

const logged = () => log.mock.calls.map((c: unknown[]) => JSON.parse(String(c[0])) as Record<string, unknown>);

describe("route wrapper", () => {
  it("rejects non-local requests before parsing or calling the handler", async () => {
    const fn = vi.fn();
    const res = await route({ body: z.object({}) }, fn)(post("{", { host: "evil.com" }));
    expect(res.status).toBe(403);
    expect(fn).not.toHaveBeenCalled();
  });

  it("rejects a cross-site text/plain POST a remote page can send without preflight", async () => {
    const fn = vi.fn();
    const headers = { ...LOCAL, origin: "https://evil.com", "sec-fetch-site": "cross-site", "content-type": "text/plain" };
    const res = await route({ body: z.object({}) }, fn)(post("{}", headers));
    expect(res.status).toBe(403);
    expect(fn).not.toHaveBeenCalled();
  });

  it("returns a plain value as JSON with 200", async () => {
    const res = await route({}, () => ({ ok: true }))(get());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it("passes a Response through untouched", async () => {
    const res = await route({}, () => new Response("raw", { status: 201 }))(get());
    expect(res.status).toBe(201);
    expect(await res.text()).toBe("raw");
  });

  it("gives 400 for a body that is not JSON", async () => {
    const fn = vi.fn();
    const res = await route({ body: z.object({}) }, fn)(post("not json"));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: BAD_JSON });
    expect(fn).not.toHaveBeenCalled();
  });

  it("gives 400 with the first issue when the body fails its schema", async () => {
    const schema = z.object({ name: z.string(), age: z.number({ invalid_type_error: "age must be a number." }) });
    const h = route({ body: schema }, ({ body }) => body);
    expect(await (await h(post('{"age":3}'))).json()).toEqual({ error: "name: Required" });
    expect(await (await h(post('{"name":"a","age":"x"}'))).json()).toEqual({ error: "age must be a number." });
    const custom = route({ body: z.unknown().superRefine((_v, ctx) => ctx.addIssue({ code: "custom", message: "Nope.", path: ["x"] })) }, () => 1);
    const res = await custom(post("{}"));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Nope." });
  });

  it("hands the parsed body, query and params to the handler", async () => {
    const fn = vi.fn((ctx: { body: unknown; query: unknown; params: unknown; signal: AbortSignal }) => ({
      ...ctx,
      request: undefined,
      signal: undefined,
    }));
    const h = route({ body: z.object({ n: z.number() }), query: z.object({ q: z.string() }) }, fn);
    const req = new Request("http://127.0.0.1:3000/api/test?q=hi", { method: "POST", headers: LOCAL, body: '{"n":1}' });
    const res = await h(req, { params: Promise.resolve({ week: "2026-W48" }) });
    expect(await res.json()).toEqual({ body: { n: 1 }, query: { q: "hi" }, params: { week: "2026-W48" } });
  });

  it("gives 400 when the query fails its schema", async () => {
    const res = await route({ query: z.object({ q: z.string().max(2, "Too long.") }) }, () => 1)(get("?q=abc"));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Too long." });
  });

  it.each([
    [new ValidationError("Bad."), 400],
    [new NotFoundError("Missing."), 404],
    [new ConflictError("Exists."), 409],
    [new UnprocessableError("Refused."), 422],
  ])("maps %o to its status with its message", async (err, status) => {
    const res = await route({}, () => {
      throw err;
    })(get());
    expect(res.status).toBe(status);
    expect(await res.json()).toEqual({ error: err.message });
  });

  it("includes reasons when a typed error carries them", async () => {
    const res = await route({}, () => {
      throw new UnprocessableError("Blocked.", ["H1", "H2"]);
    })(get());
    expect(await res.json()).toEqual({ error: "Blocked.", reasons: ["H1", "H2"] });
  });

  it("gives 502 with a generic message when the model provider fails, and logs the real one", async () => {
    const res = await route({}, async () => {
      throw new UpstreamError("All models failed: openrouter:secret-model");
    })(get());
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: UPSTREAM_MESSAGE });
    expect(logged().some((l) => String(l.error).includes("secret-model"))).toBe(true);
  });

  it("gives 500 with the route's fallback for anything else, and logs the real error", async () => {
    const res = await route({ error: "Could not do it." }, () => {
      throw new Error("C:\\secret\\path");
    })(get());
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ error: "Could not do it." });
    expect(text).not.toContain("secret");
    expect(logged()).toContainEqual(expect.objectContaining({ event: "api.failed", route: "/api/test", error: "Error: C:\\secret\\path" }));
  });

  it("uses a generic message when no fallback is given and the thrown value is not an Error", async () => {
    const res = await route({}, () => {
      throw "boom";
    })(get());
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: GENERIC_ERROR });
  });

  it("records every response through the observability log", async () => {
    await route({}, () => {
      throw new NotFoundError("x");
    })(get());
    expect(logged()).toContainEqual(expect.objectContaining({ event: "api.request", route: "/api/test", method: "GET", status: 404 }));
  });
});

describe("conflictAs", () => {
  it("rewords a conflict and rethrows anything else unchanged", () => {
    expect(() => conflictAs("Friendly.")(new ConflictError("raw path"))).toThrow(new ConflictError("Friendly."));
    const other = new Error("other");
    expect(() => conflictAs("Friendly.")(other)).toThrow(other);
  });

  it("names typed errors after their class", () => {
    expect(new NotFoundError("x").name).toBe("NotFoundError");
    expect(new ValidationError("x")).toBeInstanceOf(Error);
  });
});
