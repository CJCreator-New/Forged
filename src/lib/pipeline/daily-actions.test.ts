import { existsSync, promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  tmpRoot: "",
  humanise: true,
  variants: 2,
  softWarnings: true,
}));

vi.mock("../store/paths", () => ({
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

vi.mock("../features/flags", () => ({
  trendMode: () => false,
  humanise: () => state.humanise,
  carouselRender: () => false,
  icons: () => false,
  theme: () => "clean-light",
  styling: () => ({ corner: "rounded", card: "flat", padding: "medium" }),
  logo: () => ({ enabled: false, corner: "top-right", size: "small", opacity: 1, all_slides: false }),
  variants: () => state.variants,
  length: () => "medium",
  performanceLoop: () => ({ enabled: true, min_posts: 20, min_group: 3 }),
  linterSoftWarnings: () => state.softWarnings,
}));

vi.mock("../gateway", () => ({
  callModel: vi.fn(),
  callJson: vi.fn(),
}));

import { callJson, callModel } from "../gateway";
import { saveIdeas, readIdeas } from "../store/ideas";
import { readMarkdown, updateMarkdown } from "../store/markdown";
import { readPost, savePost, saveVariant } from "../store/posts";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
  generateVariants,
  getDailyPostState,
  humaniseText,
  keepsNumbers,
  lintPostAction,
  normalizeLength,
  pickIdeaAngle,
  regenerateLength,
  stripFences,
  updateDailyPostMeta,
} from "./daily-actions";

const mCallModel = vi.mocked(callModel);
const mCallJson = vi.mocked(callJson);
const json = (data: unknown) => ({ data, model: "test/json", attempts: ["test/json"] });

const DATE = "2099-05-10";
const SLUG = "ops-handoffs";
const LINKEDIN_MEDIUM = (
  "Ops teams spend 42 hours a week on manual handoffs.\n\n" +
  "Most teams automate the final export step instead of the messy intake step where errors actually start. ".repeat(7)
).trim();

beforeEach(async () => {
  state.tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), "postline-actions-"));
  await fs.mkdir(path.join(state.tmpRoot, "content"), { recursive: true });
  state.humanise = true;
  state.variants = 2;
  state.softWarnings = true;
  mCallModel.mockReset();
  mCallJson.mockReset();
  vi.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(async () => {
  vi.restoreAllMocks();
  await fs.rm(state.tmpRoot, { recursive: true, force: true });
});

describe("pure helpers", () => {
  it("keepsNumbers checks all numbers including comma-formatted ones", () => {
    expect(keepsNumbers("We saved 1,200 hours and 42%.", "We saved 1200 hours and 42%.")).toBe(true);
    expect(keepsNumbers("We saved 42 hours.", "We saved many hours.")).toBe(false);
  });

  it("stripFences removes markdown code fences", () => {
    expect(stripFences("```json\n{\"a\":1}\n```")).toBe('{"a":1}');
    expect(stripFences("plain text")).toBe("plain text");
  });

  it("normalizeLength maps standard to medium and validates tiers", () => {
    expect(normalizeLength("short")).toBe("short");
    expect(normalizeLength("medium")).toBe("medium");
    expect(normalizeLength("standard")).toBe("medium");
    expect(normalizeLength("long")).toBe("long");
    expect(() => normalizeLength("huge")).toThrow(ValidationError);
  });
});

describe("pickIdeaAngle, getDailyPostState, updateDailyPostMeta", () => {
  it("throws NotFoundError when ideas file is missing", async () => {
    await expect(
      pickIdeaAngle({ date: DATE, slug: "missing", angleTitle: "One" }),
    ).rejects.toThrow(NotFoundError);
  });

  it("picks a carousel angle without calling draftDaily even when draft=true", async () => {
    await saveIdeas({
      date: DATE,
      slug: SLUG,
      topic: "Ops",
      model: "m",
      angles: [
        { title: "Carousel Angle", hooks: ["h1", "h2", "h3"], format: "carousel", why_it_could_travel: "x", source_urls: [] },
        { title: "Text Angle", hooks: ["t1", "t2", "t3"], format: "text", why_it_could_travel: "y", source_urls: [] },
      ],
    });

    const out = await pickIdeaAngle({ date: DATE, slug: SLUG, angleTitle: "Carousel Angle", draft: true });
    expect(out.format).toBe("carousel");
    expect(out.picked).toBe("Carousel Angle");
    expect(out.draftResults).toBeUndefined();
    expect(mCallModel).not.toHaveBeenCalled();

    const doc = await readIdeas(DATE, SLUG);
    expect(doc.data.picked).toBe("Carousel Angle");
    expect(doc.body).toContain("## Your pick\n\nCarousel Angle");
  });

  it("picks a text angle with draft=true and hydrates body and rawBody", async () => {
    await saveIdeas({
      date: DATE,
      slug: SLUG,
      topic: "Ops",
      model: "m",
      angles: [
        { title: "Text Angle", hooks: ["t1", "t2", "t3"], format: "text", why_it_could_travel: "y", source_urls: [] },
      ],
    });
    mCallModel.mockResolvedValue({
      text: LINKEDIN_MEDIUM,
      model: "test/adapt",
      usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
      attempts: ["test/adapt"],
    });
    mCallJson.mockImplementation((async (task: string) => {
      if (task === "humanise") return json({ rewrite: LINKEDIN_MEDIUM.replace("manual handoffs", "daily handoffs"), changes: ["c"] });
      if (task === "variants") {
        return json([
          { variant_index: 1, hook: "Hook 1", body: LINKEDIN_MEDIUM.replace("manual handoffs", "daily handoffs") },
          { variant_index: 2, hook: "Hook 2", body: LINKEDIN_MEDIUM.replace("42", "42") },
        ]);
      }
      throw new Error(`unexpected ${task}`);
    }) as never);

    const out = await pickIdeaAngle({ date: DATE, slug: SLUG, angleTitle: "Text Angle", draft: true, platforms: ["linkedin"] });
    expect(out.format).toBe("text");
    expect(out.draftResults).toHaveLength(1);
    expect(out.draftResults?.[0].body).toContain("daily handoffs");
    expect(out.draftResults?.[0].rawBody).toContain("manual handoffs");
  });

  it("throws ConflictError if draft=true and target post already exists", async () => {
    await saveIdeas({
      date: DATE,
      slug: SLUG,
      topic: "Ops",
      model: "m",
      angles: [{ title: "Text Angle", hooks: ["t1", "t2", "t3"], format: "text", why_it_could_travel: "y", source_urls: [] }],
    });
    await savePost({
      date: DATE,
      platform: "linkedin",
      topic: "Ops",
      angle: "Text Angle",
      model: "m",
      body: LINKEDIN_MEDIUM,
      length: "medium",
      humanised: false,
    });

    await expect(
      pickIdeaAngle({ date: DATE, slug: SLUG, angleTitle: "Text Angle", draft: true, platforms: ["linkedin"] }),
    ).rejects.toThrow(ConflictError);
  });

  it("getDailyPostState and updateDailyPostMeta persist review_required, edit_rating, status, and variant selection", async () => {
    await savePost({
      date: DATE,
      platform: "linkedin",
      topic: "Ops",
      angle: "Text Angle",
      model: "m",
      body: LINKEDIN_MEDIUM,
      length: "medium",
      humanised: true,
      rawBody: "Raw body 42.",
    });
    await saveVariant({
      date: DATE,
      platform: "linkedin",
      topic: "Ops",
      angle: "Text Angle",
      model: "m",
      body: LINKEDIN_MEDIUM.replace("Ops teams", "Variant 1 teams"),
      length: "medium",
      humanised: true,
      variantIndex: 1,
      selected: true,
    });
    await saveVariant({
      date: DATE,
      platform: "linkedin",
      topic: "Ops",
      angle: "Text Angle",
      model: "m",
      body: LINKEDIN_MEDIUM.replace("Ops teams", "Variant 2 teams"),
      length: "medium",
      humanised: true,
      variantIndex: 2,
      selected: false,
    });

    const loaded = await getDailyPostState({ date: DATE, platform: "linkedin" });
    expect(loaded.rawBody).toBe("Raw body 42.");
    expect(loaded.variants).toHaveLength(2);

    const patched = await updateDailyPostMeta({
      date: DATE,
      platform: "linkedin",
      review_required: true,
      status: "reviewed",
      edit_rating: 4,
      selected_variant_index: 2,
    });
    expect(patched.body).toContain("Variant 2 teams");
    expect(patched.data.review_required).toBe(true);
    expect(patched.data.status).toBe("reviewed");
    expect(patched.data.edit_rating).toBe(4);
    expect(patched.data.variant_index).toBe(2);
    expect((patched.data.lint as { soft: string[] }).soft.join(" ")).toContain("S5:");

    const v1 = await readPost(DATE, "linkedin", 1);
    const v2 = await readPost(DATE, "linkedin", 2);
    expect(v1.data.selected).toBe(false);
    expect(v2.data.selected).toBe(true);
  });
});

describe("body changes reset the review", () => {
  async function reviewedPost(platform: "linkedin" | "facebook" = "linkedin", body = LINKEDIN_MEDIUM) {
    await savePost({ date: DATE, platform, topic: "Ops", angle: "Angle", model: "m", body, length: "medium", humanised: false });
    await updateDailyPostMeta({ date: DATE, platform, status: "reviewed" });
  }

  it("saves an edited body, re-lints it and sets status back to draft", async () => {
    await reviewedPost();
    const out = await updateDailyPostMeta({ date: DATE, platform: "linkedin", body: "  Edited by hand. 42 teams.  " });
    expect(out.body).toBe("Edited by hand. 42 teams.");
    expect(out.data.status).toBe("draft");
    const saved = await readPost(DATE, "linkedin");
    expect(saved.body.trim()).toBe("Edited by hand. 42 teams.");
    expect(saved.data.status).toBe("draft");
    expect(Array.isArray((saved.data.lint as { hard: unknown }).hard)).toBe(true);
  });

  it("an explicit status in the same request still wins", async () => {
    await reviewedPost();
    const out = await updateDailyPostMeta({ date: DATE, platform: "linkedin", body: "Edited. 42 teams.", status: "reviewed" });
    expect(out.data.status).toBe("reviewed");
  });

  it("rejects an empty body, and body together with a variant pick", async () => {
    await reviewedPost();
    await expect(updateDailyPostMeta({ date: DATE, platform: "linkedin", body: "   " })).rejects.toBeInstanceOf(ValidationError);
    await expect(
      updateDailyPostMeta({ date: DATE, platform: "linkedin", body: "x", selected_variant_index: 1 }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("picking a variant resets a reviewed post to draft", async () => {
    await reviewedPost();
    await saveVariant({
      date: DATE, platform: "linkedin", topic: "Ops", angle: "Angle", model: "m",
      body: LINKEDIN_MEDIUM.replace("Ops teams", "Variant teams"), length: "medium", humanised: false, variantIndex: 1, selected: false,
    });
    const out = await updateDailyPostMeta({ date: DATE, platform: "linkedin", selected_variant_index: 1 });
    expect(out.data.status).toBe("draft");
  });

  it("an applied humanise rewrite resets a reviewed post to draft", async () => {
    await reviewedPost("linkedin", "Original 42 stats.");
    state.humanise = true;
    mCallJson.mockResolvedValueOnce(json({ rewrite: "Rewritten 42 stats.", changes: ["tone"] }));
    await humaniseText({ text: "Original 42 stats.", date: DATE, platform: "linkedin" });
    expect((await readPost(DATE, "linkedin")).data.status).toBe("draft");
  });

  it("regenerating the length resets a reviewed post to draft", async () => {
    await reviewedPost("facebook", "Old facebook body 42.");
    state.humanise = false;
    mCallModel.mockResolvedValue({
      text: Array.from({ length: 65 }, (_, i) => `word${i}`).join(" "),
      model: "test/adapt",
      usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
      attempts: ["test/adapt"],
    });
    await regenerateLength({ date: DATE, platform: "facebook", length: "medium" });
    expect((await readPost(DATE, "facebook")).data.status).toBe("draft");
  });
});

describe("humaniseText", () => {
  it("makes zero model calls when humanise flag is off", async () => {
    state.humanise = false;
    const out = await humaniseText({ text: "Here is 42 items." });
    expect(out).toEqual({ skipped: true, reason: "Humanise is off." });
    expect(mCallJson).not.toHaveBeenCalled();
  });

  it("rejects rewrite and does not overwrite raw/post when numbers are dropped", async () => {
    await savePost({
      date: DATE,
      platform: "linkedin",
      topic: "Ops",
      angle: "Angle",
      model: "m",
      body: "Original 42 stats.",
      length: "medium",
      humanised: false,
    });
    mCallJson.mockResolvedValueOnce(json({ rewrite: "Original many stats.", changes: ["dropped number"] }));

    const out = await humaniseText({ text: "Original 42 stats.", date: DATE, platform: "linkedin" });
    expect(out).toEqual({
      skipped: false,
      keptNumbers: false,
      before: "Original 42 stats.",
      rewrite: "Original 42 stats.",
      changes: [],
    });
    const post = await readPost(DATE, "linkedin");
    expect(post.body.trim()).toBe("Original 42 stats.");
    expect(post.data.humanised).toBe(false);
    expect(existsSync(path.join(state.tmpRoot, "content", `daily/${DATE}/raw/linkedin.md`))).toBe(false);
  });

  it("saves raw/<platform>.md if absent and updates post + lint when keptNumbers is true", async () => {
    await savePost({
      date: DATE,
      platform: "linkedin",
      topic: "Ops",
      angle: "Angle",
      model: "m",
      body: LINKEDIN_MEDIUM,
      length: "medium",
      humanised: false,
    });
    const rewritten = LINKEDIN_MEDIUM.replace("manual handoffs", "routine handoffs");
    mCallJson.mockResolvedValueOnce(json({ rewrite: `\`\`\`\n${rewritten}\n\`\`\``, changes: ["toned down"] }));

    const out = await humaniseText({ text: LINKEDIN_MEDIUM, date: DATE, platform: "linkedin" });
    expect(out.skipped).toBe(false);
    if (!out.skipped) {
      expect(out.keptNumbers).toBe(true);
      expect(out.rewrite).toBe(rewritten);
      expect(out.lint?.passed).toBe(true);
    }

    const raw = await readMarkdown(`daily/${DATE}/raw/linkedin.md`);
    expect(raw.body.trim()).toBe(LINKEDIN_MEDIUM);
    const post = await readPost(DATE, "linkedin");
    expect(post.body.trim()).toBe(rewritten);
    expect(post.data.humanised).toBe(true);
  });
});

describe("lintPostAction", () => {
  it("normalizes standard length and respects linterSoftWarnings", () => {
    const res = lintPostAction({
      platform: "facebook",
      body: "Word ".repeat(60).trim() + " Leverage.",
      length: "standard",
      reviewRequired: true,
    });
    expect(res.passed).toBe(true);
    expect(res.soft.map((s) => s.id)).toContain("S1");
    expect(res.soft.map((s) => s.id)).toContain("S5");

    state.softWarnings = false;
    const noSoft = lintPostAction({
      platform: "facebook",
      body: "Word ".repeat(60).trim() + " Leverage.",
      length: "standard",
      reviewRequired: true,
    });
    expect(noSoft.soft).toEqual([]);
  });
});

describe("generateVariants", () => {
  it("makes zero model calls when variants flag is 1 (off)", async () => {
    state.variants = 1;
    const out = await generateVariants({ body: "Some post 42." });
    expect(out).toEqual({ skipped: true, reason: "Variants are off.", variants: [] });
    expect(mCallJson).not.toHaveBeenCalled();
  });

  it("filters out variants that drop numbers, lints each independently, and persists to variants/", async () => {
    await savePost({
      date: DATE,
      platform: "linkedin",
      topic: "Ops",
      angle: "Angle",
      model: "m",
      body: LINKEDIN_MEDIUM,
      length: "medium",
      humanised: false,
    });
    mCallJson.mockResolvedValueOnce(
      json([
        { variant_index: 1, hook: "Bad number", body: LINKEDIN_MEDIUM.replace("42", "many") },
        { variant_index: 2, hook: "Good hook", body: LINKEDIN_MEDIUM.replace("Ops teams", "Engineering teams") },
      ]),
    );

    const out = await generateVariants({ body: LINKEDIN_MEDIUM, date: DATE, platform: "linkedin", count: 2 });
    expect(out.skipped).toBe(false);
    expect(out.variants).toHaveLength(1);
    expect(out.variants[0].variant_index).toBe(1);
    expect(out.variants[0].body).toContain("Engineering teams");

    const saved = await readPost(DATE, "linkedin", 1);
    expect(saved.body).toContain("Engineering teams");
    expect(existsSync(path.join(state.tmpRoot, "content", `daily/${DATE}/variants/linkedin-v2.md`))).toBe(false);
  });
});

describe("generateVariants overwrite guard", () => {
  it.each([1, 2, 3])("throws ConflictError before any model call when v%i exists", async (idx) => {
    await saveVariant({
      date: DATE,
      platform: "linkedin",
      topic: "Ops",
      angle: "Angle",
      model: "m",
      body: "Owner variant 42.",
      length: "medium",
      humanised: false,
      variantIndex: idx,
    });
    const file = path.join(state.tmpRoot, "content", `daily/${DATE}/variants/linkedin-v${idx}.md`);
    const before = await fs.readFile(file, "utf8");

    await expect(
      generateVariants({ body: LINKEDIN_MEDIUM, date: DATE, platform: "linkedin", count: 2 }),
    ).rejects.toBeInstanceOf(ConflictError);
    expect(mCallJson).not.toHaveBeenCalled();
    expect(mCallModel).not.toHaveBeenCalled();
    expect(await fs.readFile(file, "utf8")).toBe(before);
  });
});

describe("regenerateLength", () => {
  it("removes the outdated raw/ copy when humanise is off", async () => {
    await savePost({
      date: DATE,
      platform: "facebook",
      topic: "Ops",
      angle: "Angle",
      model: "m",
      body: "Humanised facebook body 42.",
      length: "short",
      humanised: true,
      rawBody: "Old raw facebook body 42.",
    });
    const rawFile = path.join(state.tmpRoot, "content", `daily/${DATE}/raw/facebook.md`);
    expect(existsSync(rawFile)).toBe(true);
    state.humanise = false;
    mCallModel.mockResolvedValue({
      text: Array.from({ length: 65 }, (_, i) => `word${i}`).join(" "),
      model: "test/adapt",
      usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
      attempts: ["test/adapt"],
    });

    await regenerateLength({ date: DATE, platform: "facebook", length: "medium" });

    expect(existsSync(rawFile)).toBe(false);
    expect((await readPost(DATE, "facebook")).data.humanised).toBe(false);
  });

  it("normalizes standard -> medium, backs up previous body, retries once on range miss, and updates post", async () => {
    await savePost({
      date: DATE,
      platform: "facebook",
      topic: "Ops",
      angle: "Angle",
      model: "m",
      body: "Old facebook body 42.",
      length: "short",
      humanised: false,
    });
    state.humanise = false;

    const goodFacebookMedium = Array.from({ length: 65 }, (_, i) => `word${i}`).join(" ");
    mCallModel
      .mockResolvedValueOnce({
        text: "Too short.",
        model: "test/adapt",
        usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
        attempts: ["test/adapt"],
      })
      .mockResolvedValueOnce({
        text: goodFacebookMedium,
        model: "test/adapt",
        usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
        attempts: ["test/adapt"],
      });

    const out = await regenerateLength({ date: DATE, platform: "facebook", length: "standard" });
    expect(out.ok).toBe(true);
    expect(out.length).toBe("medium");
    expect(out.body).toBe(goodFacebookMedium);
    expect(out.previousPath).toMatch(new RegExp(`^daily/${DATE}/raw/facebook-prev-medium-.+\\.md$`));
    expect(out.lint.passed).toBe(true);
    expect(mCallModel).toHaveBeenCalledTimes(2);

    const prev = await readMarkdown(out.previousPath!);
    expect(prev.body.trim()).toBe("Old facebook body 42.");

    const updated = await readPost(DATE, "facebook");
    expect(updated.data.length).toBe("medium");
    expect(updated.body.trim()).toBe(goodFacebookMedium);
  });

  it("leaves two distinct backup files when regenerating the same length twice", async () => {
    await savePost({
      date: DATE,
      platform: "facebook",
      topic: "Ops",
      angle: "Angle",
      model: "m",
      body: "Version 1.",
      length: "medium",
      humanised: false,
    });
    state.humanise = false;

    const v2 = Array.from({ length: 65 }, (_, i) => `two${i}`).join(" ");
    const v3 = Array.from({ length: 65 }, (_, i) => `three${i}`).join(" ");
    mCallModel
      .mockResolvedValueOnce({
        text: v2,
        model: "test/adapt-v2",
        usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
        attempts: ["test/adapt-v2"],
      })
      .mockResolvedValueOnce({
        text: v3,
        model: "test/adapt-v3",
        usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
        attempts: ["test/adapt-v3"],
      });

    const first = await regenerateLength({ date: DATE, platform: "facebook", length: "medium" });
    const second = await regenerateLength({ date: DATE, platform: "facebook", length: "medium" });

    expect(first.previousPath).toBeTruthy();
    expect(second.previousPath).toBeTruthy();
    expect(first.previousPath).not.toBe(second.previousPath);
    expect((await readMarkdown(first.previousPath!)).body.trim()).toBe("Version 1.");
    expect((await readMarkdown(second.previousPath!)).body.trim()).toBe(v2);
  });

  it("rejects an empty rewrite from regenerateLength without overwriting the post or writing a backup", async () => {
    await savePost({
      date: DATE,
      platform: "facebook",
      topic: "Ops",
      angle: "Angle",
      model: "m",
      body: "Keep this text.",
      length: "medium",
      humanised: false,
    });
    state.humanise = false;
    mCallModel.mockResolvedValue({
      text: "```\n   \n```",
      model: "test/adapt-empty",
      usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
      attempts: ["test/adapt-empty"],
    });

    await expect(
      regenerateLength({ date: DATE, platform: "facebook", length: "medium" }),
    ).rejects.toBeInstanceOf(ValidationError);

    const post = await readPost(DATE, "facebook");
    expect(post.body.trim()).toBe("Keep this text.");
    expect(existsSync(path.join(state.tmpRoot, "content", `daily/${DATE}/raw`))).toBe(false);
  });
});

describe("P-04 daily server fixes", () => {
  it("rejects an empty humanise rewrite without wiping the existing post", async () => {
    await savePost({
      date: DATE,
      platform: "linkedin",
      topic: "Ops",
      angle: "Angle",
      model: "m",
      body: "Original post without numbers.",
      length: "medium",
      humanised: false,
    });
    mCallJson.mockResolvedValueOnce(json({ rewrite: "```\n   \n```", changes: ["blank"] }));

    await expect(
      humaniseText({ text: "Original post without numbers.", date: DATE, platform: "linkedin" }),
    ).rejects.toBeInstanceOf(ValidationError);

    const post = await readPost(DATE, "linkedin");
    expect(post.body.trim()).toBe("Original post without numbers.");
    expect(post.data.humanised).toBe(false);
    expect(existsSync(path.join(state.tmpRoot, "content", `daily/${DATE}/raw/linkedin.md`))).toBe(false);
  });

  it("clears selected variant and re-runs lint when editing, humanising, or regenerating", async () => {
    await savePost({
      date: DATE,
      platform: "linkedin",
      topic: "Ops",
      angle: "Angle",
      model: "m",
      body: LINKEDIN_MEDIUM,
      length: "medium",
      humanised: false,
      variantIndex: 2,
    });
    await saveVariant({
      date: DATE,
      platform: "linkedin",
      topic: "Ops",
      angle: "Angle",
      model: "real/variants-model",
      body: LINKEDIN_MEDIUM,
      length: "medium",
      humanised: false,
      variantIndex: 2,
      selected: true,
    });

    const edited = await updateDailyPostMeta({ date: DATE, platform: "linkedin", body: "Too short." });
    expect(edited.data.variant_index).toBeUndefined();
    expect((await readPost(DATE, "linkedin", 2)).data.selected).toBe(false);
    expect((edited.data.lint as { hard: string[] }).hard.length).toBeGreaterThan(0);

    const repicked = await updateDailyPostMeta({ date: DATE, platform: "linkedin", selected_variant_index: 2 });
    expect(repicked.data.variant_index).toBe(2);
    expect(repicked.data.model).toBe("real/variants-model");
    expect((await readPost(DATE, "linkedin", 2)).data.selected).toBe(true);

    mCallJson.mockResolvedValueOnce(json({ rewrite: "Humanised 42 short.", changes: ["c"] }));
    await humaniseText({ text: "Original 42.", date: DATE, platform: "linkedin" });
    expect((await readPost(DATE, "linkedin")).data.variant_index).toBeUndefined();
    expect((await readPost(DATE, "linkedin", 2)).data.selected).toBe(false);
    expect(((await readPost(DATE, "linkedin")).data.lint as { hard: string[] }).hard.length).toBeGreaterThan(0);

    await updateDailyPostMeta({ date: DATE, platform: "linkedin", selected_variant_index: 2 });
    state.humanise = false;
    mCallModel.mockResolvedValueOnce({
      text: LINKEDIN_MEDIUM,
      model: "real/adapt-regen",
      usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
      attempts: ["real/adapt-regen"],
    });
    await regenerateLength({ date: DATE, platform: "linkedin", length: "medium" });
    const afterRegen = await readPost(DATE, "linkedin");
    expect(afterRegen.data.variant_index).toBeUndefined();
    expect(afterRegen.data.model).toBe("real/adapt-regen");
    expect((await readPost(DATE, "linkedin", 2)).data.selected).toBe(false);
  });

  it("generateVariants records the real model returned by callJson", async () => {
    await savePost({
      date: DATE,
      platform: "linkedin",
      topic: "Ops",
      angle: "Angle",
      model: "stale/post-model",
      body: LINKEDIN_MEDIUM,
      length: "medium",
      humanised: false,
    });
    mCallJson.mockResolvedValueOnce({
      data: [
        { variant_index: 1, hook: "Hook 1", body: LINKEDIN_MEDIUM },
        { variant_index: 2, hook: "Hook 2", body: LINKEDIN_MEDIUM.replace("Ops teams", "Product teams") },
      ],
      model: "real/variants-llm",
      attempts: ["real/variants-llm"],
    });

    await generateVariants({ body: LINKEDIN_MEDIUM, date: DATE, platform: "linkedin", count: 2 });
    expect((await readPost(DATE, "linkedin", 1)).data.model).toBe("real/variants-llm");
    expect((await readPost(DATE, "linkedin", 2)).data.model).toBe("real/variants-llm");
  });
});

describe("text changed while the model call runs", () => {
  const KEPT = "This post changed while it was being rewritten, so your version was kept as it is.";
  const reply = (text: string) => ({
    text,
    model: "test/adapt",
    usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
    attempts: ["test/adapt"],
  });
  const REWRITE = Array.from({ length: 65 }, (_, i) => `word${i}`).join(" ");
  const seed = (over: Partial<Parameters<typeof savePost>[0]> = {}) =>
    savePost({ date: DATE, platform: "facebook", topic: "Ops", angle: "Angle", model: "m", body: "Before 42.", length: "medium", humanised: false, ...over });
  const edit = (patch: Record<string, unknown>) => updateDailyPostMeta({ date: DATE, platform: "facebook", ...patch });
  const file = () => fs.readFile(path.join(state.tmpRoot, "content", `daily/${DATE}/facebook.md`), "utf8");
  const backups = async () => {
    const names = await fs.readdir(path.join(state.tmpRoot, "content", `daily/${DATE}/raw`)).catch(() => [] as string[]);
    const docs = await Promise.all(names.filter((n) => n.includes("-prev-")).map((n) => readMarkdown(`daily/${DATE}/raw/${n}`)));
    return docs.map((d) => d.body.trim());
  };

  it.each([
    ["a body edit", { body: "Edited during the call 42." }],
    ["a review", { status: "reviewed" }],
  ])("regenerate keeps %s and reports a conflict", async (_name, patch) => {
    await seed();
    state.humanise = false;
    let saved = "";
    mCallModel.mockImplementationOnce(async () => {
      await edit(patch);
      saved = await file();
      return reply(REWRITE);
    });
    const err = await regenerateLength({ date: DATE, platform: "facebook", length: "medium" }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ConflictError);
    expect((err as Error).message).toBe(KEPT);
    expect(await file()).toBe(saved);
    expect(await backups()).toEqual([]);
  });

  it.each([
    ["a body edit", { body: "Edited during the call 42." }],
    ["a review", { status: "reviewed" }],
  ])("humanise keeps %s and reports a conflict", async (_name, patch) => {
    await seed();
    let saved = "";
    mCallJson.mockImplementationOnce((async () => {
      await edit(patch);
      saved = await file();
      return json({ rewrite: "Rewritten 42.", changes: [] });
    }) as never);
    const err = await humaniseText({ text: "Before 42.", date: DATE, platform: "facebook" }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ConflictError);
    expect((err as Error).message).toBe(KEPT);
    expect(await file()).toBe(saved);
    expect(existsSync(path.join(state.tmpRoot, "content", `daily/${DATE}/raw`))).toBe(false);
  });

  it("regenerate does not replace a post created during the call", async () => {
    state.humanise = false;
    mCallModel.mockImplementationOnce(async () => {
      await seed({ body: "Made in another tab." });
      return reply(REWRITE);
    });
    await expect(
      regenerateLength({ date: DATE, platform: "facebook", length: "medium", topic: "Ops", angle: "Angle" }),
    ).rejects.toBeInstanceOf(ConflictError);
    expect((await readPost(DATE, "facebook")).body.trim()).toBe("Made in another tab.");
  });

  it("humanise backs up the text on disk even when an older raw copy exists", async () => {
    await seed({ humanised: true, rawBody: "Old raw 42." });
    await edit({ body: "My own edit 42." });
    mCallJson.mockResolvedValueOnce(json({ rewrite: "Rewritten 42.", changes: [] }));
    await humaniseText({ text: "My own edit 42.", date: DATE, platform: "facebook" });
    expect((await readPost(DATE, "facebook")).body.trim()).toBe("Rewritten 42.");
    expect(await backups()).toEqual(["My own edit 42."]);
    expect((await readMarkdown(`daily/${DATE}/raw/facebook.md`)).body.trim()).toBe("Old raw 42.");
  });

  it("a blank humanise reply keeps the regenerated text", async () => {
    await seed({ body: "No digits here." });
    const plain = "word ".repeat(65).trim();
    mCallModel.mockResolvedValue(reply(plain));
    mCallJson.mockResolvedValueOnce(json({ rewrite: "```\n   \n```", changes: [] }));
    const out = await regenerateLength({ date: DATE, platform: "facebook", length: "medium" });
    expect(out.body).toBe(plain);
    const post = await readPost(DATE, "facebook");
    expect(post.body.trim()).toBe(plain);
    expect(post.data.humanised).toBe(false);
  });
});

describe("the original behind the variants", () => {
  const pickVariant = (selected_variant_index: number) => updateDailyPostMeta({ date: DATE, platform: "linkedin", selected_variant_index });
  const saveBody = (body: string) => updateDailyPostMeta({ date: DATE, platform: "linkedin", body });
  const original = async () => (await getDailyPostState({ date: DATE, platform: "linkedin" })).original;

  beforeEach(async () => {
    const base = { date: DATE, platform: "linkedin", topic: "Ops", angle: "Angle", model: "m", length: "medium" as const, humanised: false };
    await savePost({ ...base, body: "Model text 42." });
    await saveVariant({ ...base, body: "Variant one 42.", variantIndex: 1 });
    await saveVariant({ ...base, body: "Variant two 42.", variantIndex: 2 });
  });

  it("is the text right before the first variant was chosen, edits included", async () => {
    await saveBody("My edited text 42.");
    expect((await pickVariant(2)).original).toBe("My edited text 42.");
    expect((await pickVariant(1)).original).toBe("My edited text 42.");
    expect(await original()).toBe("My edited text 42.");
    await saveBody("My edited text 42.");
    expect(await original()).toBe("My edited text 42.");
    expect((await readPost(DATE, "linkedin")).body.trim()).toBe("My edited text 42.");
  });

  it("follows later edits, a humanise and a regenerate", async () => {
    await pickVariant(2);
    await saveBody("Variant two, reworked 42.");
    expect(await original()).toBe("Variant two, reworked 42.");
    expect((await pickVariant(1)).original).toBe("Variant two, reworked 42.");

    mCallJson.mockResolvedValueOnce(json({ rewrite: "Humanised 42.", changes: [] }));
    await humaniseText({ text: "Variant one 42.", date: DATE, platform: "linkedin" });
    expect((await pickVariant(2)).original).toBe("Humanised 42.");

    state.humanise = false;
    mCallModel.mockResolvedValue({
      text: LINKEDIN_MEDIUM,
      model: "test/adapt",
      usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
      attempts: ["test/adapt"],
    });
    await regenerateLength({ date: DATE, platform: "linkedin", length: "medium" });
    expect(await original()).toBe(LINKEDIN_MEDIUM);
    expect((await pickVariant(1)).original).toBe(LINKEDIN_MEDIUM);
  });

  it("two variant picks at the same time do not lose it", async () => {
    await Promise.all([pickVariant(1), pickVariant(2)]);
    expect(await original()).toBe("Model text 42.");
  });

  it("is null for an old post whose original was never saved", async () => {
    await updateMarkdown(`daily/${DATE}/variants/linkedin-v1.md`, (doc) => {
      doc.data.selected = true;
      return doc;
    });
    await updateMarkdown(`daily/${DATE}/linkedin.md`, (doc) => ({ ...doc, body: "\nVariant one 42.\n" }));
    expect(await original()).toBeNull();
    expect((await pickVariant(2)).original).toBeNull();
  });
});
