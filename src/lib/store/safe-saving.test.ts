import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  tmpRoot: "",
}));

vi.mock("./paths", () => ({
  get CONTENT_ROOT() {
    return path.join(state.tmpRoot, "content");
  },
  resolveContentPath: (rel: string) => {
    if (!rel || rel.includes("\0")) throw new Error("Path must be a non-empty string.");
    const root = path.join(state.tmpRoot, "content");
    const abs = path.resolve(root, rel);
    const r = path.relative(root, abs);
    if (r === "" || r.startsWith("..") || path.isAbsolute(r)) {
      throw new Error(`Path is outside content/: ${rel}`);
    }
    return abs;
  },
}));

vi.mock("../gateway", () => ({
  callModel: vi.fn(),
  callJson: vi.fn(),
}));

vi.mock("../features/flags", () => ({
  trendMode: () => false,
  humanise: () => false,
  carouselRender: () => false,
  icons: () => false,
  theme: () => "clean-light",
  styling: () => ({ corner: "rounded", card: "flat", padding: "medium" }),
  logo: () => ({ enabled: false, corner: "top-right", size: "small", opacity: 1, all_slides: false }),
  variants: () => 1,
  length: () => "medium",
  performanceLoop: () => ({ enabled: true, min_posts: 20, min_group: 3 }),
  linterSoftWarnings: () => true,
}));

import { callModel } from "../gateway";
import { ConflictError } from "../http/errors";
import { draftDaily } from "../pipeline";
import { regenerateLength } from "../pipeline/daily-actions";
import { generateWeekPillar, regenerateWeekPost } from "../pipeline/week";
import { createMarkdown, readMarkdown, updateMarkdown, writeMarkdown } from "./markdown";
import { readPost, savePost } from "./posts";
import { getWeekDates, readWeekPost, saveWeekPost, updateWeekPost } from "./weeks";

const mCallModel = vi.mocked(callModel);

const VALID_LINKEDIN =
  "Short hook line.\n\n" + "Practical ops insight without fluff. ".repeat(20);

beforeEach(async () => {
  state.tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), "postline-safe-save-"));
  await fs.mkdir(path.join(state.tmpRoot, "content"), { recursive: true });
  mCallModel.mockReset();
  vi.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(async () => {
  vi.restoreAllMocks();
  await fs.rm(state.tmpRoot, { recursive: true, force: true });
});

describe("P-03 safe saving", () => {
  it("updateMarkdown does not deadlock and skips writing when updater returns null", async () => {
    const rel = "daily/2099-01-01/linkedin.md";
    await writeMarkdown(rel, { data: { status: "draft", count: 1 }, body: "initial" });

    const updated = await updateMarkdown(rel, (doc) => {
      doc.data.count = Number(doc.data.count) + 1;
      doc.body = "updated";
      return doc;
    });
    expect(updated.data.count).toBe(2);
    expect((await readMarkdown(rel)).body.trim()).toBe("updated");

    const skipped = await updateMarkdown(rel, () => null);
    expect(skipped.data.count).toBe(2);
    expect((await readMarkdown(rel)).body.trim()).toBe("updated");
  });

  it("50 pairs of parallel updateWeekPost edits lose nothing", async () => {
    const week = "2099-W10";
    const date = getWeekDates(week)[0];
    await saveWeekPost({
      week,
      date,
      platform: "linkedin",
      topic: "Topic",
      angle: "Angle",
      model: "test/model",
      body: "initial body",
      length: "medium",
      humanised: false,
      reviewRequired: false,
      editRating: null,
    });

    await Promise.all(
      Array.from({ length: 50 }, (_, i) =>
        Promise.all([
          updateWeekPost(week, date, "linkedin", { body: `body-${i}` }),
          updateWeekPost(week, date, "linkedin", { review_required: i % 2 === 0 }),
        ]),
      ),
    );

    const final = await readWeekPost(week, date, "linkedin");
    expect(final.data.topic).toBe("Topic");
    expect(final.data.angle).toBe("Angle");
    expect(final.body.trim()).toMatch(/^body-\d+$/);
    expect(typeof final.data.review_required).toBe("boolean");
  }, 30000);

  it("50 pairs of parallel updateMarkdown edits lose nothing", async () => {
    const rel = "daily/2099-01-02/counter.md";
    await writeMarkdown(rel, { data: { a: 0, b: 0 }, body: "x" });
    await Promise.all(
      Array.from({ length: 50 }, () =>
        Promise.all([
          updateMarkdown(rel, (doc) => {
            doc.data.a = Number(doc.data.a) + 1;
            return doc;
          }),
          updateMarkdown(rel, (doc) => {
            doc.data.b = Number(doc.data.b) + 1;
            return doc;
          }),
        ]),
      ),
    );
    const counter = await readMarkdown(rel);
    expect(counter.data.a).toBe(50);
    expect(counter.data.b).toBe(50);
  }, 30000);

  it("createMarkdown rejects a second concurrent write without overwriting", async () => {
    const rel = "daily/2099-01-03/linkedin.md";
    const results = await Promise.allSettled([
      createMarkdown(rel, { data: { owner: "first" }, body: "first body" }),
      createMarkdown(rel, { data: { owner: "second" }, body: "second body" }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason.code).toBe("EEXIST");

    const saved = await readMarkdown(rel);
    expect(["first", "second"]).toContain(saved.data.owner);
    expect(saved.body.trim()).toBe(`${String(saved.data.owner)} body`);
  });

  it("a week post reviewed during regenerate survives", async () => {
    const week = "2099-W11";
    const date = getWeekDates(week)[0];

    mCallModel.mockResolvedValueOnce({
      text: "Pillar draft body for testing.",
      model: "test/pillar",
      usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
      attempts: ["test/pillar"],
    });
    await generateWeekPillar(week, { goal: "Ops clarity", topic: "Ops", angle: "Clarity" });
    await saveWeekPost({
      week,
      date,
      platform: "linkedin",
      topic: "Ops",
      angle: "Clarity",
      model: "test/model",
      body: "Original body before regen.",
      length: "medium",
      humanised: false,
      status: "draft",
    });

    mCallModel.mockImplementationOnce(async () => {
      await updateWeekPost(week, date, "linkedin", { status: "reviewed", body: "Reviewed body!" });
      return {
        text: VALID_LINKEDIN,
        model: "test/regen",
        usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
        attempts: ["test/regen"],
      };
    });

    const out = await regenerateWeekPost(week, date, "linkedin");
    expect(out.skipped).toBe(true);
    expect(out.notes).toContain("skipped_reviewed");

    const final = await readWeekPost(week, date, "linkedin");
    expect(final.data.status).toBe("reviewed");
    expect(final.body.trim()).toBe("Reviewed body!");
  });

  it("a daily post reviewed during regenerateLength survives", async () => {
    const date = "2099-01-04";
    await savePost({
      date,
      platform: "linkedin",
      topic: "Ops",
      angle: "Clarity",
      model: "test/model",
      body: "Original daily body.",
      length: "medium",
      humanised: false,
    });

    let reviewed = false;
    mCallModel.mockImplementation(async () => {
      if (!reviewed) {
        reviewed = true;
        await updateMarkdown(`daily/${date}/linkedin.md`, (doc) => {
          doc.data.status = "reviewed";
          doc.body = "\nReviewed daily body!\n";
          return doc;
        });
      }
      return {
        text: VALID_LINKEDIN,
        model: "test/regen",
        usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
        attempts: ["test/regen"],
      };
    });

    await expect(regenerateLength({ date, platform: "linkedin", length: "short" })).rejects.toBeInstanceOf(ConflictError);
    const final = await readPost(date, "linkedin");
    expect(final.data.status).toBe("reviewed");
    expect(final.body.trim()).toBe("Reviewed daily body!");
  });

  it("the second of two concurrent draftDaily requests throws ConflictError (409)", async () => {
    const date = "2099-01-05";
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let started = 0;

    mCallModel.mockImplementation(async () => {
      started++;
      if (started === 2) release();
      await gate;
      return {
        text: VALID_LINKEDIN,
        model: "test/adapt",
        usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
        attempts: ["test/adapt"],
      };
    });

    const settled = await Promise.allSettled([
      draftDaily({ date, topic: "Ops", angle: "Angle", platforms: ["linkedin"] }),
      draftDaily({ date, topic: "Ops", angle: "Angle", platforms: ["linkedin"] }),
    ]);

    const fulfilled = settled.filter((s) => s.status === "fulfilled");
    const rejected = settled.filter((s) => s.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(ConflictError);
    expect((rejected[0] as PromiseRejectedResult).reason.status).toBe(409);
  });
});
