import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { check, fc, RUNS } from "./fc";

const trendState = vi.hoisted(() => ({ on: false, sourceUrls: [] as string[], modelUrls: [] as string[][] }));
vi.mock("../lib/features/flags", () => ({
  trendMode: () => trendState.on,
  humanise: () => true,
  variants: () => 2,
  length: () => "medium",
  linterSoftWarnings: () => true,
  carouselRender: () => false,
}));
vi.mock("../lib/trends", () => ({
  fetchTrends: async () =>
    trendState.on
      ? { query: "q", items: trendState.sourceUrls.map((url) => ({ title: "t", url, snippet: "s" })), sourceUrls: trendState.sourceUrls }
      : { query: "", items: [], sourceUrls: [] },
  formatTrendContext: () => "<trend_context></trend_context>",
}));
vi.mock("../lib/store/ideas", () => ({ saveIdeas: vi.fn(async () => "ideas/2099-12-30-prop.md") }));
vi.mock("../lib/gateway", () => ({
  callModel: vi.fn(),
  callJson: vi.fn(async () => ({
    data: trendState.modelUrls.map((urls, i) => ({
      title: `Angle ${i}`,
      hooks: ["a", "b", "c"],
      format: "text",
      why_it_could_travel: "w",
      source_urls: urls,
    })),
    model: "test/json",
    attempts: ["test/json"],
  })),
}));

import { isLocalRequest } from "../lib/local-guard";
import { logStructured, redactSecrets } from "../lib/observability";
import { buildDeckHtml, buildSlideHtml, escapeHtml } from "../lib/render/html";
import { validateDeck, type Deck } from "../lib/deck";
import { generateAngles } from "../lib/pipeline";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function makeHeaders(h: Record<string, string | undefined>): Headers | null {
  try {
    const headers = new Headers();
    for (const [k, v] of Object.entries(h)) if (v !== undefined) headers.set(k, v);
    return headers;
  } catch {
    return null;
  }
}

function hostIsLocal(host: string): boolean {
  let hostname: string;
  try {
    hostname = new URL(`http://${host.trim()}`).hostname;
  } catch {
    const m = /^([^:]+):\d+$/.exec(host.trim());
    if (!m) return false;
    hostname = m[1].toLowerCase();
  }
  if (`http://${host.trim()}`.includes("@")) return false;
  return hostname === "127.0.0.1" || hostname === "localhost";
}
function ipIsLoopback(v: string): boolean {
  const t = v.trim();
  const v4 = /^(?:::ffff:)?127\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/i.exec(t);
  if (v4) return v4.slice(1).every((o) => Number(o) <= 255);
  return t === "::1";
}

const adversarialHost = fc.oneof(
  fc.constantFrom(
    "127.0.0.1", "localhost", "LOCALHOST:3000", "127.0.0.1:3000", "127.0.0.1.evil.com", "localhost.evil.com",
    "localhost@evil.com", "evil.com@localhost", "127.0.0.1:80:81", "127.0.0.1.", "localhost.", "[::1]", "[::1]:3000",
    "0.0.0.0", "127.1", "2130706433", "0x7f000001", "lоcalhost", "localhost:99999", " localhost ",
    "localhost/evil", "localhost#x", "127.0.0.1%2e", "10.0.0.5", "192.168.1.10:3000", "",
  ),
  fc.tuple(fc.constantFrom("127.0.0.1", "localhost", "evil.com"), fc.string({ maxLength: 12 })).map(([a, b]) => a + b),
  fc.tuple(fc.string({ maxLength: 12 }), fc.constantFrom("127.0.0.1", "localhost")).map(([a, b]) => a + b),
  fc.domain(),
  fc.ipV4().map((ip) => `${ip}:3000`),
);
const forwarded = fc.option(
  fc.oneof(
    fc.constantFrom("127.0.0.1", "::1", "::ffff:127.0.0.1", "10.0.0.5", "127.0.0.1, 10.0.0.5", "10.0.0.5, 127.0.0.1",
      "127.0.0.1.evil.com", "unknown", "", " 127.0.0.1 ", "127.0.0.999", "::ffff:10.0.0.5", "0:0:0:0:0:0:0:1"),
    fc.ipV4(),
    fc.ipV6(),
    fc.string({ maxLength: 20 }),
  ),
  { nil: undefined },
);

describe("local guard", () => {
  it("accepts a request only when host is loopback and forwarded headers are absent or loopback", () =>
    check(
      fc.property(adversarialHost, forwarded, forwarded, (host, xff, xri) => {
        const headers = makeHeaders({ host, "x-forwarded-for": xff, "x-real-ip": xri });
        fc.pre(headers !== null);
        if (isLocalRequest(headers!)) {
          const h = headers!.get("host")!;
          expect(hostIsLocal(h), `host ${JSON.stringify(h)}`).toBe(true);
          const f = headers!.get("x-forwarded-for");
          const r = headers!.get("x-real-ip");
          if (f !== null) expect(ipIsLoopback(f), `xff ${JSON.stringify(f)}`).toBe(true);
          if (r !== null) expect(ipIsLoopback(r), `x-real-ip ${JSON.stringify(r)}`).toBe(true);
        }
      }),
    ));

  it.each<Record<string, string>>([
    { host: "localhost:99999" },
    { host: "localhost", "x-forwarded-for": "127.0.0.999" },
    { host: "localhost", "x-real-ip": "127.0.0.256" },
  ])("rejects out-of-range octets and ports: %o", (headers) => {
    expect(isLocalRequest(new Headers(headers))).toBe(false);
  });

  it("still lets genuine loopback requests through (guard is not trivially closed)", () =>
    check(
      fc.property(
        fc.constantFrom("127.0.0.1", "localhost", "LocalHost"),
        fc.option(fc.integer({ min: 1, max: 65535 }), { nil: undefined }),
        fc.option(fc.constantFrom("127.0.0.1", "::1", "::ffff:127.0.0.1", "127.8.9.10"), { nil: undefined }),
        (name, port, xff) => {
          const headers = makeHeaders({ host: port ? `${name}:${port}` : name, "x-forwarded-for": xff })!;
          expect(isLocalRequest(headers)).toBe(true);
        },
      ),
    ));
});

const secretChar = fc.oneof(
  { weight: 6, arbitrary: fc.constantFrom(..."abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_.") },
  { weight: 1, arbitrary: fc.constantFrom('"', "\\", "/", "<", ">", "&", "'", " ", "é", "\u0001", "\t") },
);
const secretArb = fc
  .array(secretChar, { minLength: 8, maxLength: 40 })
  .map((cs) => cs.join(""))
  .filter((s) => s.trim().length >= 8 && s === s.trim());

function captureLog(fn: () => void): string {
  const lines: string[] = [];
  vi.spyOn(console, "log").mockImplementation((...a: unknown[]) => void lines.push(a.map(String).join(" ")));
  fn();
  return lines.join("\n");
}

describe("log redaction", () => {
  it("never prints a secret, raw or JSON-escaped, wherever it sits in the fields", () =>
    check(
      fc.property(secretArb, fc.string({ maxLength: 20 }), fc.string({ maxLength: 20 }), fc.nat(3), (secret, pre, post, depth) => {
        vi.stubEnv("PROP_TEST_API_KEY", secret);
        let field: unknown = `${pre}${secret}${post}`;
        for (let i = 0; i < depth; i++) field = i % 2 ? [field] : { k: field };
        const out = captureLog(() => logStructured("evt", { error: field, [`k${secret}`]: 1 }));
        vi.unstubAllEnvs();
        expect(out).not.toContain(secret);
        expect(out).not.toContain(JSON.stringify(secret).slice(1, -1));
        expect(JSON.stringify(JSON.parse(out))).not.toContain(JSON.stringify(secret).slice(1, -1));
      }),
    ));

  it("redacts a secret fully even when another secret is a prefix of it", () =>
    check(
      fc.property(secretArb, fc.array(secretChar, { minLength: 1, maxLength: 10 }).map((c) => c.join("")), (a, tail) => {
        const b = a + tail;
        fc.pre(b.trim() === b);
        for (const [first, second] of [[a, b], [b, a]]) {
          vi.stubEnv("PROP_A_API_KEY", first);
          vi.stubEnv("PROP_B_API_KEY", second);
          const out = redactSecrets(`x ${b} y`);
          vi.unstubAllEnvs();
          expect(out).toBe("x [redacted] y");
        }
      }),
    ));
});

const hostileText = fc.oneof(
  fc.string({ maxLength: 60 }),
  fc.constantFrom(
    "<script>alert(1)</script>", '"><img src=x onerror=alert(1)>', "</main><script>x</script>", "{{BODY}}{{LOGO}}",
    "' onmouseover='x", "&lt;script&gt;", "<!--", "]]>", "</style><script>", "javascript:alert(1)", "$&$'$`",
  ),
  fc.array(fc.constantFrom("<", ">", '"', "'", "&", "{", "}", "$", "\\", "a", " "), { maxLength: 40 }).map((a) => a.join("")),
);
const titleArb = hostileText.map((t) => t.slice(0, 60));
const bodyArb = fc.array(hostileText, { maxLength: 3 }).map((ls) => ls.map((l) => l.replace(/\n/g, " ")).join("\n"));

function deckFrom(slides: { title: string; body: string }[], channel: "linkedin" | "instagram"): Deck {
  const types = slides.map((_s, i) => (i === 0 ? "cover" : i === slides.length - 1 ? "cta" : "point"));
  const res = validateDeck({
    deck_id: "prop-deck",
    channel,
    size: { w: 1080, h: 1350 },
    theme: "dark-tech",
    colors: { bg: "#0b1220", text: "#f5f7fa", accent: "#4fd1c5", muted: "#8a94a6" },
    slides: slides.map((s, i) => ({ type: types[i], title: s.title, body: s.body, icon: null })),
  });
  if (!res.ok) throw new Error(res.errors.join("; "));
  return res.deck;
}
const count = (s: string, ch: string) => s.split(ch).length - 1;

describe("slide HTML", () => {
  it("escapeHtml output has no markup characters and decodes back to the input", () =>
    check(
      fc.property(fc.string({ unit: "grapheme", maxLength: 80 }), (s) => {
        const e = escapeHtml(s);
        expect(e).not.toMatch(/[<>"']/);
        const decoded = e.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
        expect(decoded).toBe(s);
      }),
    ));

  it("user text adds no tags, attributes or quotes to slide or deck HTML", () =>
    check(
      fc.property(
        fc.array(fc.record({ title: titleArb, body: bodyArb }), { minLength: 7, maxLength: 10 }),
        fc.constantFrom("linkedin" as const, "instagram" as const),
        (slides, channel) => {
          const deck = deckFrom(slides, channel);
          const safeBody = (b: string) => b.split("\n").filter((l) => l.trim().length > 0).map(() => "a").join("\n");
          const baseline = deckFrom(slides.map((sl) => ({ title: "a", body: safeBody(sl.body) })), channel);
          for (let i = 0; i < deck.slides.length; i++) {
            const html = buildSlideHtml(deck, i);
            const base = buildSlideHtml(baseline, i);
            for (const ch of ["<", ">", '"', "'"]) expect(count(html, ch), `char ${ch} slide ${i}`).toBe(count(base, ch));
            expect(html).not.toMatch(/<\s*(?:script|img)\b/i);
          }
          const deckHtml = buildDeckHtml(deck);
          expect(deckHtml).not.toMatch(/<\s*(?:script|img)\b/i);
          expect(count(deckHtml, "<main")).toBe(deck.slides.length);
        },
      ),
      Math.min(RUNS, 150),
    ));
});

const urlArb = fc.webUrl({ withQueryParameters: true });

describe("angle source URLs", () => {
  let n = 0;
  beforeEach(() => {
    trendState.on = false;
    trendState.sourceUrls = [];
    trendState.modelUrls = [];
  });

  it("[regression 573ecf2/60f1cb5] keeps only URLs from the trend context; none when trend mode is off", async () =>
    check(
      fc.asyncProperty(
        fc.boolean(),
        fc.uniqueArray(urlArb, { maxLength: 5 }),
        fc.array(fc.array(fc.oneof(urlArb, fc.string({ maxLength: 20 })), { maxLength: 4 }), { minLength: 5, maxLength: 7 }),
        fc.nat(),
        async (on, sources, invented, pick) => {
          trendState.on = on;
          trendState.sourceUrls = sources;
          trendState.modelUrls = invented.map((urls, i) => (sources.length ? [...urls, sources[(pick + i) % sources.length]] : urls));
          const r = await generateAngles({ date: "2099-12-30", topic: `prop topic ${n++}` });
          const allowed = new Set(sources);
          for (const a of r.angles) {
            if (!on) expect(a.source_urls).toEqual([]);
            else for (const u of a.source_urls) expect(allowed.has(u), u).toBe(true);
          }
          if (on && sources.length) expect(r.angles.some((a) => a.source_urls.length > 0)).toBe(true);
        },
      ),
      Math.min(RUNS, 100),
    ));
});

describe("gateway errors", () => {
  it("never surfaces the API key from upstream error bodies, statuses or network errors", async () => {
    const real = await vi.importActual<typeof import("../lib/gateway")>("../lib/gateway");
    await check(
      fc.asyncProperty(
        secretArb.filter((s) => /^[\x21-\x7e]+$/.test(s)),
        fc.constantFrom(400, 401, 403, 404, 418, 429, 500, 502, 503),
        fc.constantFrom("status", "throw", "garbage", "echo"),
        fc.string({ maxLength: 20 }),
        async (key, status, mode, noise) => {
          vi.stubEnv("OPENROUTER_API_KEY", key);
          vi.stubEnv("OPENAI_API_KEY", "");
          vi.stubEnv("ANTHROPIC_API_KEY", "");
          const body = `{"error":{"message":"bad key ${key} ${noise}"}}`;
          vi.stubGlobal("fetch", vi.fn(async () => {
            if (mode === "throw") throw new Error(`connect ECONNREFUSED with header Bearer ${key}`);
            if (mode === "garbage") return new Response(`<html>${key}</html>`, { status: 200 });
            if (mode === "echo") return new Response(JSON.stringify({ choices: [] , error: key }), { status: 200 });
            return new Response(body, { status, headers: { "content-type": "application/json" } });
          }));
          const logs: string[] = [];
          for (const m of ["log", "error", "warn"] as const)
            vi.spyOn(console, m).mockImplementation((...a: unknown[]) => void logs.push(a.map(String).join(" ")));
          let message = "";
          try {
            await real.callModel("ideas", { user: "hi" }, { timeoutMs: 1000 });
          } catch (err) {
            message = err instanceof Error ? `${err.message} ${String(err.stack)}` : String(err);
          }
          vi.restoreAllMocks();
          vi.unstubAllGlobals();
          vi.unstubAllEnvs();
          expect(message).not.toContain(key);
          expect(logs.join("\n")).not.toContain(key);
        },
      ),
      Math.min(RUNS, 100),
    );
  });
});
