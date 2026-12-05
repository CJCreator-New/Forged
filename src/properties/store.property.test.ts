// Property tests for the content store and the performance ranking.
import { promises as fsp } from "node:fs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { rankAngles } from "../lib/perf/rank";
import { withFileLock, writeFileAtomic } from "../lib/store/atomic";
import { assertSlug, slugify } from "../lib/store/daily";
import { LOG_COLUMNS, formatLogMarkdown, parseLogMarkdown, type LogEntry } from "../lib/store/log";
import { readMarkdown, writeMarkdown } from "../lib/store/markdown";
import { CONTENT_ROOT, resolveContentPath } from "../lib/store/paths";
import { EDIT_RATINGS } from "../lib/store/weeks";
import { check, fc } from "./fc";

const inside = (p: string) => {
  const rel = path.relative(CONTENT_ROOT, p);
  return rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel);
};

const pathish = fc.oneof(
  fc.string(),
  fc.string({ unit: "grapheme" }),
  fc
    .array(fc.constantFrom("..", ".", "a", "b", "", "/", "\\", "..\\..", "\0", "é", "~", "C:"), { maxLength: 8 })
    .map((parts) => parts.join(fc.sample(fc.constantFrom("/", "\\"), 1)[0])),
  fc.constantFrom("/etc/passwd", "../x", "a/../../x", "a/..", ".", "./", "\\\\server\\share"),
);

async function tempDirInContent(): Promise<{ rel: string; abs: string }> {
  await fsp.mkdir(CONTENT_ROOT, { recursive: true });
  const abs = await fsp.mkdtemp(path.join(CONTENT_ROOT, ".prop-"));
  return { rel: path.relative(CONTENT_ROOT, abs), abs };
}

describe("resolveContentPath", () => {
  it("either throws or returns a path strictly inside content/", () => {
    check(
      fc.property(pathish, (p) => {
        let out: string;
        try {
          out = resolveContentPath(p);
        } catch {
          return;
        }
        expect(inside(out)).toBe(true);
      }),
    );
  });

  it("does not follow a symlink inside content/ out of content/", async () => {
    const { rel, abs } = await tempDirInContent();
    const outside = await fsp.mkdtemp(path.join(os.tmpdir(), "prop-outside-"));
    try {
      await fsp.symlink(outside, path.join(abs, "link"), "dir");
      await check(
        fc.asyncProperty(fc.stringMatching(/^[a-z]{1,8}(\/[a-z]{1,8}){0,2}$/), async (tail) => {
          let out: string;
          try {
            out = resolveContentPath(`${rel}/link/${tail}`);
          } catch {
            return;
          }
          // The lexical result is inside; the real target must be too.
          let probe = out;
          while (!fs.existsSync(probe)) probe = path.dirname(probe);
          const real = path.join(fs.realpathSync(probe), path.relative(probe, out));
          expect(inside(real) || real.startsWith(fs.realpathSync(CONTENT_ROOT) + path.sep)).toBe(true);
        }),
        50,
      );
    } finally {
      await fsp.rm(abs, { recursive: true, force: true });
      await fsp.rm(outside, { recursive: true, force: true });
    }
  });

  it("rejects a dangling symlink whose target would be created outside content/", async () => {
    const { rel, abs } = await tempDirInContent();
    const target = path.join(os.tmpdir(), `prop-dangling-${process.pid}-${Date.now()}`);
    try {
      await fsp.symlink(target, path.join(abs, "dangling"));
      expect(() => resolveContentPath(`${rel}/dangling`)).toThrow(/outside content/);
    } finally {
      await fsp.rm(abs, { recursive: true, force: true });
    }
  });
});

const cellText = fc.string({
  unit: fc.oneof(fc.constantFrom("|", "\\", " ", "\n", "\r\n", "\t", "-", ":"), fc.string({ minLength: 1, maxLength: 1 }), fc.constantFrom("é", "→", "😀")),
  maxLength: 20,
});
const nullableNum = fc.option(fc.integer({ min: -1e9, max: 1e9 }), { nil: null });
const entryArb: fc.Arbitrary<LogEntry> = fc.record({
  date: fc.stringMatching(/^20\d\d-[01]\d-[0-3]\d$/),
  post_id: fc.stringMatching(/^[a-z0-9-]{1,20}$/),
  platform: fc.constantFrom("linkedin", "instagram", "facebook"),
  topic: cellText,
  format: fc.constantFrom("text", "carousel"),
  length: fc.constantFrom("short", "medium", "long"),
  variant: fc.integer({ min: 1, max: 3 }),
  minutes: nullableNum,
  edit_rating: fc.option(fc.constantFrom(...EDIT_RATINGS), { nil: null }),
  reach: nullableNum,
  followers: nullableNum,
});
// Documented lossy steps of the table format: newlines become spaces, cells are trimmed.
const normaliseCell = (s: string) => s.replace(/\r?\n/g, " ").trim();

describe("log table", () => {
  it("round-trips: pipes and backslashes survive, columns never shift", () => {
    check(
      fc.property(fc.array(entryArb, { maxLength: 6 }), (entries) => {
        const md = formatLogMarkdown(entries);
        const back = parseLogMarkdown(md);
        expect(back).toEqual(entries.map((e) => ({ ...e, topic: normaliseCell(e.topic) })));
        for (const line of md.split("\n").filter((l) => l.startsWith("| 20"))) {
          // every data row still has exactly the 11 columns
          expect(parseLogMarkdown(`| ${LOG_COLUMNS.join(" | ")} |\n${line}\n`)).toHaveLength(1);
        }
      }),
    );
  });
});

describe("atomic writes", () => {
  it("[regression 419a502] concurrent writeMarkdown calls never tear a file or leave temp files", async () => {
    const { rel, abs } = await tempDirInContent();
    try {
      await check(
        fc.asyncProperty(
          fc.uniqueArray(fc.string({ minLength: 1, maxLength: 2000 }), { minLength: 2, maxLength: 8 }),
          async (bodies) => {
            const target = `${rel}/post.md`;
            await Promise.all(bodies.map((body, i) => writeMarkdown(target, { data: { i }, body })));
            const doc = await readMarkdown(target);
            const i = doc.data.i as number;
            expect(Number.isInteger(i)).toBe(true);
            expect(doc.body.trim()).toBe(bodies[i].trim());
            expect((await fsp.readdir(abs)).filter((f) => f.endsWith(".tmp"))).toEqual([]);
          },
        ),
        40,
      );
    } finally {
      await fsp.rm(abs, { recursive: true, force: true });
    }
  });

  it("locked writeFileAtomic: final content is exactly one of the writes", async () => {
    const { abs } = await tempDirInContent();
    try {
      await check(
        fc.asyncProperty(
          fc.uniqueArray(fc.string({ minLength: 1, maxLength: 5000 }), { minLength: 2, maxLength: 8 }),
          async (contents) => {
            const file = path.join(abs, "f.txt");
            await Promise.all(contents.map((c) => withFileLock(file, () => writeFileAtomic(file, c))));
            expect(contents).toContain(await fsp.readFile(file, "utf8"));
            expect((await fsp.readdir(abs)).filter((f) => f.endsWith(".tmp"))).toEqual([]);
          },
        ),
        40,
      );
    } finally {
      await fsp.rm(abs, { recursive: true, force: true });
    }
  });
});

describe("markdown store", () => {
  it("reads and writes any body, including Object.prototype names, without crashing", async () => {
    const { rel, abs } = await tempDirInContent();
    try {
      await check(
        fc.asyncProperty(
          fc.oneof(fc.constantFrom("valueOf", "constructor", "toString", "__proto__", "hasOwnProperty"), fc.string({ minLength: 1 })),
          async (body) => {
            await writeMarkdown(`${rel}/b.md`, { data: { k: 1 }, body });
            const doc = await readMarkdown(`${rel}/b.md`);
            expect(doc.body.trim()).toBe(body.trim());
          },
        ),
        60,
      );
    } finally {
      await fsp.rm(abs, { recursive: true, force: true });
    }
  });

  it("each read returns fresh data: mutating one read never leaks into the next", async () => {
    const { rel, abs } = await tempDirInContent();
    try {
      await check(
        fc.asyncProperty(fc.integer(), fc.integer(), async (k, junk) => {
          await writeMarkdown(`${rel}/c.md`, { data: { k }, body: "same body" });
          const first = await readMarkdown(`${rel}/c.md`);
          first.data.k = junk;
          expect((await readMarkdown(`${rel}/c.md`)).data.k).toBe(k);
        }),
        30,
      );
    } finally {
      await fsp.rm(abs, { recursive: true, force: true });
    }
  });
});

describe("slugify", () => {
  it("is a valid, idempotent slug of 1 to 40 characters", () => {
    check(
      fc.property(fc.oneof(fc.string(), fc.string({ unit: "grapheme" })), (topic) => {
        const s = slugify(topic);
        expect(s).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
        expect(s.length).toBeGreaterThanOrEqual(1);
        expect(s.length).toBeLessThanOrEqual(40);
        expect(slugify(s)).toBe(s);
        expect(assertSlug(s)).toBe(s);
      }),
    );
  });
});

const perfEntry: fc.Arbitrary<LogEntry> = fc.record({
  date: fc.constant("2026-11-24"),
  post_id: fc.string({ maxLength: 5 }),
  platform: fc.constantFrom("linkedin", "instagram", "facebook"),
  topic: fc.oneof(fc.constantFrom("AI", "HR", "ops", " AI ", "", "a", "A"), fc.string({ maxLength: 4 })),
  format: fc.constantFrom("text", "carousel", "Carousel", "", " text "),
  length: fc.constant("medium"),
  variant: fc.constant(1),
  minutes: fc.constant(null),
  edit_rating: fc.option(fc.constantFrom(...EDIT_RATINGS), { nil: null }),
  reach: fc.option(fc.oneof(fc.integer({ min: 0, max: 1e6 }), fc.double({ noNaN: false })), { nil: null }),
  followers: fc.constant(null),
});
const perfConfig = fc.record({ min_posts: fc.integer({ min: 1, max: 30 }), min_group: fc.integer({ min: 1, max: 5 }) });

describe("rankAngles", () => {
  it("never throws, is deterministic, and respects both thresholds", () => {
    check(
      fc.property(fc.array(perfEntry, { maxLength: 40 }), perfConfig, (entries, cfg) => {
        const a = rankAngles(entries, cfg);
        expect(rankAngles(entries, cfg)).toEqual(a);
        if (a.loggedCount < cfg.min_posts) {
          expect(a.active).toBe(false);
          expect(a.ranked).toEqual([]);
          expect(a.needed).toBe(cfg.min_posts - a.loggedCount);
        }
        for (const g of a.ranked) expect(g.count).toBeGreaterThanOrEqual(cfg.min_group);
      }),
    );
  });

  it("is invariant under shuffling the log rows", () => {
    check(
      fc.property(
        fc.array(perfEntry, { maxLength: 40 }).chain((entries) =>
          fc.tuple(fc.constant(entries), fc.shuffledSubarray(entries, { minLength: entries.length })),
        ),
        perfConfig,
        ([entries, shuffled], cfg) => {
          expect(rankAngles(shuffled, cfg)).toEqual(rankAngles(entries, cfg));
        },
      ),
    );
  });
});
