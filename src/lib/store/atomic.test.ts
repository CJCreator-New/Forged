import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { withFileLock, writeFileAtomic } from "./atomic";
import { resolveContentPath } from "./paths";
import { getWeekDates, readWeekPost, saveWeekPost } from "./weeks";

const WEEK = "2097-W42";
const DATES = getWeekDates(WEEK);
const tmpDirs: string[] = [];

afterEach(async () => {
  await fs.rm(resolveContentPath(`weeks/${WEEK}`), { recursive: true, force: true });
  for (const dir of tmpDirs.splice(0)) {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

describe("atomic storage and concurrency safety", () => {
  it("serializes concurrent saveWeekPost calls without torn reads or leftover tmp files", async () => {
    const day0 = DATES[0];
    const total = 20;

    await Promise.all(
      Array.from({ length: total }, (_, idx) =>
        saveWeekPost({
          week: WEEK,
          date: day0,
          platform: "linkedin",
          topic: `Topic-${idx}`,
          angle: `Angle-${idx}`,
          model: "openrouter/test",
          body: `Complete body line 1 for write #${idx}\nComplete body line 2 for write #${idx}`,
          length: "medium",
          humanised: false,
        }),
      ),
    );

    const saved = await readWeekPost(WEEK, day0, "linkedin");
    expect(saved.data.platform).toBe("linkedin");
    const match = /^Topic-(\d+)$/.exec(String(saved.data.topic));
    expect(match).not.toBeNull();
    const winnerIdx = match![1];
    expect(saved.data.angle).toBe(`Angle-${winnerIdx}`);
    expect(saved.body.trim()).toBe(
      `Complete body line 1 for write #${winnerIdx}\nComplete body line 2 for write #${winnerIdx}`,
    );

    const dayDir = resolveContentPath(`weeks/${WEEK}/days/${day0}`);
    const entries = await fs.readdir(dayDir);
    expect(entries.some((name) => name.endsWith(".tmp"))).toBe(false);
  });

  it("serializes read-modify-write sequences under withFileLock", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "postline-atomic-"));
    tmpDirs.push(dir);
    const target = path.join(dir, "counter.json");
    await writeFileAtomic(target, JSON.stringify({ count: 0 }));

    await Promise.all(
      Array.from({ length: 15 }, () =>
        withFileLock(target, async () => {
          const parsed = JSON.parse(await fs.readFile(target, "utf8")) as { count: number };
          await new Promise((r) => setTimeout(r, 2));
          await writeFileAtomic(target, JSON.stringify({ count: parsed.count + 1 }));
        }),
      ),
    );

    const final = JSON.parse(await fs.readFile(target, "utf8")) as { count: number };
    expect(final.count).toBe(15);
    const entries = await fs.readdir(dir);
    expect(entries).toEqual(["counter.json"]);
  });
});
