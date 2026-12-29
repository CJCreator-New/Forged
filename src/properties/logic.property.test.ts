import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { HARD_MAX, HASHTAG_RANGE, fitHashtags, type Platform } from "../lib/channels";
import { LENGTH_TIERS, LOGO_CORNERS, LOGO_SIZES } from "../lib/config";
import { FeaturesConfigSchema, type FeaturesConfig } from "../lib/config/schemas";
import { CARDS, CORNERS, PADDINGS, THEME_NAMES } from "../lib/deck";
import { evaluatePostExportGate } from "../lib/export/shared";
import { FEATURE_DEFAULTS } from "../lib/features/defaults";
import * as flags from "../lib/features/flags";
import { applyFeaturePatch } from "../lib/features/patch";
import { lintPost } from "../lib/linter";
import { assertDateInWeek, assertWeek, getWeekDates } from "../lib/schemas/calendar";
import { keepsNumbers, numbersIn, stripFences } from "../lib/pipeline/shared";
import { check, fc } from "./fc";

const PLATFORMS: Platform[] = ["linkedin", "instagram", "facebook"];
const platformArb = fc.constantFrom(...PLATFORMS);

const stylingArb = fc.record({
  corner: fc.constantFrom(...CORNERS),
  card: fc.constantFrom(...CARDS),
  padding: fc.constantFrom(...PADDINGS),
});
const logoArb = fc.record({
  enabled: fc.boolean(),
  corner: fc.constantFrom(...LOGO_CORNERS),
  size: fc.constantFrom(...LOGO_SIZES),
  opacity: fc.double({ min: 0.6, max: 1, noNaN: true }),
  all_slides: fc.boolean(),
});
const perfArb = fc.record({
  enabled: fc.boolean(),
  min_posts: fc.integer({ min: 1, max: 500 }),
  min_group: fc.integer({ min: 1, max: 50 }),
});
const configArb: fc.Arbitrary<FeaturesConfig> = fc.record({
  trend_mode: fc.boolean(),
  humanise: fc.boolean(),
  carousel_render: fc.boolean(),
  icons: fc.boolean(),
  theme: fc.constantFrom(...THEME_NAMES),
  styling: stylingArb,
  logo: logoArb,
  variants: fc.constantFrom(1 as const, 2 as const, 3 as const),
  length: fc.constantFrom(...LENGTH_TIERS),
  performance_loop: perfArb,
  linter_soft_warnings: fc.boolean(),
});
const validPatchArb = fc
  .record(
    {
      trend_mode: fc.boolean(),
      humanise: fc.boolean(),
      carousel_render: fc.boolean(),
      icons: fc.boolean(),
      theme: fc.constantFrom(...THEME_NAMES),
      styling: fc.record(
        { corner: fc.constantFrom(...CORNERS), card: fc.constantFrom(...CARDS), padding: fc.constantFrom(...PADDINGS) },
        { requiredKeys: ["corner"] },
      ),
      logo: fc.record(
        {
          enabled: fc.boolean(),
          corner: fc.constantFrom(...LOGO_CORNERS),
          size: fc.constantFrom(...LOGO_SIZES),
          opacity: fc.double({ min: 0.6, max: 1, noNaN: true }),
          all_slides: fc.boolean(),
        },
        { requiredKeys: ["enabled"] },
      ),
      variants: fc.constantFrom(1, 2, 3),
      length: fc.constantFrom(...LENGTH_TIERS),
      performance_loop: fc.record(
        { enabled: fc.boolean(), min_posts: fc.integer({ min: 1, max: 99 }), min_group: fc.integer({ min: 1, max: 9 }) },
        { requiredKeys: ["enabled"] },
      ),
      linter_soft_warnings: fc.boolean(),
    },
    { requiredKeys: [] },
  )
  .filter((p) => Object.keys(p).length > 0);

describe("applyFeaturePatch", () => {
  it("[regression 85444f6] never throws on arbitrary JSON current and patch", () => {
    const junk = fc.oneof(
      fc.jsonValue(),
      fc.constant(null),
      fc.array(fc.jsonValue()),
      fc.record({ styling: fc.jsonValue(), logo: fc.jsonValue(), performance_loop: fc.jsonValue() }, { requiredKeys: [] }),
    );
    const patch = fc.oneof(fc.jsonValue(), validPatchArb);
    check(
      fc.property(junk, patch, (current, p) => {
        const r = applyFeaturePatch(current, p);
        expect(typeof r.ok).toBe("boolean");
      }),
    );
  });

  it("[regression 85444f6] a valid patch on a non-object current still applies", () => {
    check(
      fc.property(fc.oneof(fc.constant(null), fc.array(fc.integer()), fc.integer(), fc.string()), validPatchArb, (current, p) => {
        const r = applyFeaturePatch(current, p);
        expect(r.ok).toBe(true);
      }),
    );
  });

  it("valid config + ok patch -> schema-valid result, idempotent", () => {
    check(
      fc.property(configArb, validPatchArb, (cfg, p) => {
        const once = applyFeaturePatch(cfg, p);
        expect(once.ok).toBe(true);
        if (!once.ok) return;
        expect(FeaturesConfigSchema.safeParse(once.next).success).toBe(true);
        const twice = applyFeaturePatch(once.next, p);
        expect(twice.ok && twice.next).toEqual(once.next);
      }),
    );
  });

  it("unknown top-level keys are always rejected", () => {
    const known = new Set(Object.keys(FEATURE_DEFAULTS));
    const unknownKey = fc.string({ minLength: 1 }).filter((k) => !known.has(k) && k !== "__proto__");
    check(
      fc.property(configArb, validPatchArb, unknownKey, fc.jsonValue(), (cfg, p, k, v) => {
        const r = applyFeaturePatch(cfg, { ...p, [k]: v });
        expect(r.ok).toBe(false);
      }),
    );
  });
});

describe("features config loading", () => {
  let tmp = "";
  let file = "";
  let tick = 0;
  beforeAll(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), "postline-prop-flags-"));
    fs.mkdirSync(path.join(tmp, "config"));
    file = path.join(tmp, "config", "features.json");
    vi.spyOn(process, "cwd").mockReturnValue(tmp);
  });
  afterAll(() => {
    vi.restoreAllMocks();
    fs.rmSync(tmp, { recursive: true, force: true });
  });
  const write = (obj: unknown) => {
    fs.writeFileSync(file, JSON.stringify(obj));
    const t = new Date(Date.UTC(2030, 0, 1) + ++tick * 1000);
    fs.utimesSync(file, t, t);
  };
  const snapshot = () => ({
    trend_mode: flags.trendMode(),
    humanise: flags.humanise(),
    carousel_render: flags.carouselRender(),
    icons: flags.icons(),
    theme: flags.theme(),
    styling: flags.styling(),
    logo: flags.logo(),
    variants: flags.variants(),
    length: flags.length(),
    performance_loop: flags.performanceLoop(),
    linter_soft_warnings: flags.linterSoftWarnings(),
  });

  it("[regression 62c6fdc] every flag reflects the file after each change", () => {
    check(
      fc.property(fc.array(configArb, { minLength: 2, maxLength: 4 }), (configs) => {
        for (const cfg of configs) {
          write(cfg);
          expect(snapshot()).toEqual(cfg);
        }
      }),
      Math.min(Number(process.env.FC_RUNS ?? 200), 300),
    );
  }, 30_000);

  it("any partial config is completed with FEATURE_DEFAULTS", () => {
    const keys = Object.keys(FEATURE_DEFAULTS) as (keyof FeaturesConfig)[];
    check(
      fc.property(configArb, fc.subarray(keys), (cfg, picked) => {
        const partial = Object.fromEntries(picked.map((k) => [k, cfg[k]]));
        write(partial);
        const got = snapshot() as Record<string, unknown>;
        for (const k of keys) expect(got[k]).toEqual(picked.includes(k) ? cfg[k] : FEATURE_DEFAULTS[k]);
      }),
      Math.min(Number(process.env.FC_RUNS ?? 200), 300),
    );
  });
});

describe("fitHashtags", () => {
  const tagArb = fc.oneof(
    fc.string(),
    fc.stringMatching(/^#?[A-Za-z0-9_]{1,12}$/),
    fc.constantFrom("#AI", "#ai", "ops", "#Ops 🚀", "#hr-tech", "", "#", "#über", "#日本"),
  );
  const norm = (t: string) => t.replace(/[^\p{L}\p{N}_]/gu, "");

  it("[regression ce2391c] respects channel limits and tag shape", () => {
    check(
      fc.property(platformArb, fc.array(tagArb, { maxLength: 20 }), (p, tags) => {
        const out = fitHashtags(p, tags);
        expect(out.length).toBeLessThanOrEqual(HASHTAG_RANGE[p].max);
        for (const t of out) expect(t).toMatch(/^#[\p{L}\p{N}_]+$/u);
      }),
    );
  });

  it("idempotent, case-insensitively unique, order-preserving subset", () => {
    check(
      fc.property(platformArb, fc.array(tagArb, { maxLength: 20 }), (p, tags) => {
        const out = fitHashtags(p, tags);
        expect(fitHashtags(p, out)).toEqual(out);
        const lower = out.map((t) => t.toLowerCase());
        expect(new Set(lower).size).toBe(lower.length);
        const normalised = tags.map(norm).filter(Boolean).map((w) => `#${w}`);
        let i = 0;
        for (const t of out) {
          while (i < normalised.length && normalised[i] !== t) i++;
          expect(i).toBeLessThan(normalised.length);
          i++;
        }
      }),
    );
  });
});

describe("pipeline shared helpers", () => {
  const body = fc.string().filter((s) => !s.includes("`"));
  const lang = fc.constantFrom("", "json", "ts", "markdown");

  it("stripFences unwraps any fenced body and is idempotent", () => {
    check(
      fc.property(lang, body, fc.constantFrom("\n", ""), (l, x, nl) => {
        expect(stripFences("```" + l + "\n" + x + nl + "```")).toBe(x.trim());
        expect(stripFences(stripFences(x))).toBe(stripFences(x));
      }),
    );
  });

  it("[regression 85444f6] uppercase and mixed-case language tags are stripped", () => {
    check(
      fc.property(fc.constantFrom("JSON", "Json", "TS", "Markdown"), body, (l, x) => {
        expect(stripFences("```" + l + "\n" + x + "\n```")).toBe(x.trim());
      }),
    );
  });

  it("keepsNumbers is reflexive and survives appended text", () => {
    check(
      fc.property(fc.string(), fc.string(), (x, y) => {
        expect(keepsNumbers(x, x)).toBe(true);
        expect(keepsNumbers(x, x + " " + y)).toBe(true);
        expect(keepsNumbers(x, y + " " + x)).toBe(true);
      }),
    );
  });

  it("thousands separators do not change the number", () => {
    check(
      fc.property(fc.integer({ min: 1000, max: 999_999_999 }), (n) => {
        const grouped = n.toLocaleString("en-US");
        expect(numbersIn(grouped)).toEqual([String(n)]);
        expect(keepsNumbers(`reach ${grouped}`, `reach ${n}`)).toBe(true);
        expect(keepsNumbers(`reach ${n}`, `reach ${grouped}`)).toBe(true);
      }),
    );
  });
});

describe("linter", () => {
  const EMOJI = [
    "😀", "🚀", "❤️", "👍🏽", "👩‍💻", "👨‍👩‍👧", "🇮🇳", "🏳️‍🌈", "1️⃣", "✅", "☕", "🤖", "✨", "🔥",
  ];
  const insertAt = (s: string, i: number, x: string) => s.slice(0, i % (s.length + 1)) + x + s.slice(i % (s.length + 1));
  const ascii = fc.string({ unit: fc.constantFrom(..."abcdefghijklmnopqrstuvwxyz ABC.,?!\n0123456789".split("")), maxLength: 400 });
  const ids = (r: { hard: { id: string }[] }) => r.hard.map((h) => h.id);

  it("never throws on arbitrary input", () => {
    check(
      fc.property(platformArb, fc.string({ unit: "binary", maxLength: 500 }), fc.option(fc.constantFrom(...LENGTH_TIERS), { nil: undefined }), (p, b, l) => {
        const r = lintPost({ platform: p, body: b, length: l, hashtags: [b], hook: b });
        expect(r.passed).toBe(r.hard.length === 0);
      }),
    );
  });

  it("inserting any emoji anywhere is a hard H1", () => {
    check(
      fc.property(platformArb, ascii, fc.constantFrom(...EMOJI), fc.nat(), (p, b, e, i) => {
        expect(ids(lintPost({ platform: p, body: insertAt(b, i, e) }))).toContain("H1");
      }),
    );
  });

  it("inserting an em dash anywhere is a hard H2", () => {
    check(
      fc.property(platformArb, ascii, fc.nat(), (p, b, i) => {
        expect(ids(lintPost({ platform: p, body: insertAt(b, i, "—") }))).toContain("H2");
      }),
    );
  });

  it("a body over the platform hard max is a hard H5", () => {
    const capped = PLATFORMS.filter((p) => HARD_MAX[p] !== null);
    check(
      fc.property(fc.constantFrom(...capped), fc.integer({ min: 1, max: 500 }), (p, extra) => {
        expect(ids(lintPost({ platform: p, body: "a".repeat((HARD_MAX[p] as number) + extra) }))).toContain("H5");
      }),
    );
  });

  it("text-default symbols (© ® ™ ↔ ↕) are not emoji; with U+FE0F they are", () => {
    check(
      fc.property(platformArb, ascii, fc.constantFrom("©", "®", "™", "↔", "↕"), fc.nat(), (p, b, sym, i) => {
        expect(ids(lintPost({ platform: p, body: insertAt(b, i, sym) }))).not.toContain("H1");
        expect(ids(lintPost({ platform: p, body: insertAt(b, i, sym + "️") }))).toContain("H1");
      }),
    );
  });

  it("clean lowercase ascii prose within limits has no hard issues", () => {
    const word = fc.constantFrom("ops", "team", "data", "the", "plan", "ships", "faster", "with", "fewer", "steps", "today");
    check(
      fc.property(platformArb, fc.array(word, { maxLength: 300 }), (p, ws) => {
        expect(lintPost({ platform: p, body: ws.join(" ") }).hard).toEqual([]);
      }),
    );
  });
});

describe("evaluatePostExportGate", () => {
  const status = fc.constantFrom("draft", "reviewed", "rendered", "exported", undefined);
  const reviewed = fc.constantFrom(true, false, "true", undefined);

  it("[regression 10679f1] review-required post is unblocked iff reviewed===true or status reviewed/exported", () => {
    check(
      fc.property(platformArb, fc.boolean(), reviewed, status, (p, required, rv, st) => {
        const data: Record<string, unknown> = { review_required: required, lint: { hard: [], soft: [] } };
        if (rv !== undefined) data.reviewed = rv;
        if (st !== undefined) data.status = st;
        const gate = evaluatePostExportGate({ data, body: "ops team plans" }, p);
        const ok = rv === true || st === "reviewed" || st === "exported";
        expect(gate.reviewBlocked).toBe(required && !ok);
        expect(gate.allowed).toBe(!(required && !ok));
      }),
    );
  });
});

function isoWeekOf(date: string): string {
  const d = new Date(0);
  const [y, m, day] = date.split("-").map(Number);
  d.setUTCFullYear(y, m - 1, day);
  const dow = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dow);
  const isoYear = d.getUTCFullYear();
  const jan1 = new Date(0);
  jan1.setUTCFullYear(isoYear, 0, 1);
  const week = Math.floor((d.getTime() - jan1.getTime()) / 86_400_000 / 7) + 1;
  return `${String(isoYear).padStart(4, "0")}-W${String(week).padStart(2, "0")}`;
}

describe("ISO week calendar", () => {
  const weekArb = fc
    .tuple(fc.integer({ min: 1, max: 9999 }), fc.integer({ min: 1, max: 53 }))
    .map(([y, w]) => `${String(y).padStart(4, "0")}-W${String(w).padStart(2, "0")}`);

  it("every valid week has 7 consecutive dates, Monday first, each in that ISO week", () => {
    check(
      fc.property(weekArb, (week) => {
        try {
          assertWeek(week);
        } catch {
          return;
        }
        const dates = getWeekDates(week);
        expect(dates).toHaveLength(7);
        for (const date of dates) {
          expect(isoWeekOf(date)).toBe(week);
          expect(assertDateInWeek(week, date)).toBe(date);
        }
      }),
    );
  });

  it("week 53 is accepted exactly when the ISO year has one", () => {
    check(
      fc.property(fc.integer({ min: 1, max: 9999 }), (y) => {
        const week = `${String(y).padStart(4, "0")}-W53`;
        let accepted = true;
        try {
          assertWeek(week);
        } catch {
          accepted = false;
        }
        expect(accepted).toBe(isoWeekOf(`${String(y).padStart(4, "0")}-12-28`) === week);
      }),
    );
  });
});

