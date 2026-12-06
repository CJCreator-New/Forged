import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { withFileLock, writeFileAtomic } from "./atomic";
import { resolveContentPath } from "./paths";
import { getWeekDates, readWeekPost, saveWeekPost } from "./weeks";

const WEEK = "2097-W42";
const DATES = getWeekDates(WEEK);
const tmpDirs: string[] = [];

afterEach(async () => {
  vi.restoreAllMocks();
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

  it("retries a rename that Windows refuses while another process holds the target open", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "postline-atomic-"));
    tmpDirs.push(dir);
    const file = path.join(dir, "post.md");
    await fs.writeFile(file, "old", "utf8");
    const realRename = fs.rename.bind(fs);
    let failures = 0;
    vi.spyOn(fs, "rename").mockImplementation(async (from, to) => {
      if (failures < 3) {
        failures++;
        throw Object.assign(new Error("EPERM: operation not permitted, rename"), { code: "EPERM" });
      }
      return realRename(from, to);
    });
    await writeFileAtomic(file, "new");
    expect(await fs.readFile(file, "utf8")).toBe("new");
    expect(await fs.readdir(dir)).toEqual(["post.md"]);
  });

  it("gives up on a rename that keeps failing and leaves no temp file", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "postline-atomic-"));
    tmpDirs.push(dir);
    const file = path.join(dir, "post.md");
    vi.spyOn(fs, "rename").mockRejectedValue(Object.assign(new Error("EPERM"), { code: "EPERM" }));
    await expect(writeFileAtomic(file, "new")).rejects.toThrow("EPERM");
    expect(await fs.readdir(dir)).toEqual([]);
  });
});

