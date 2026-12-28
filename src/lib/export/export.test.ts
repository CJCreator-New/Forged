import { promises as fs } from "node:fs";
import zlib from "node:zlib";
import { ZipArchive } from "archiver";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readMarkdown, writeMarkdown } from "../store/markdown";
import { resolveContentPath } from "../store/paths";
import { saveWeekDeck, saveWeekPost } from "../store/weeks";
import {
  ExportBlockedError,
  ExportNotFoundError,
  ExportValidationError,
  assertWeek,
  exportDeck,
  exportDeckZipBuffer,
  exportPost,
  exportWeekZip,
} from "./index";

const DATE_1 = "2099-11-24";
const DATE_2 = "2099-11-25";
const WEEK = "2099-W48";

function readZipEntries(buf: Buffer): Record<string, Buffer> {
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= 0; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) throw new Error("Not a valid ZIP buffer: missing EOCD");

  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const entries: Record<string, Buffer> = {};

  let ptr = cdOffset;
  for (let i = 0; i < totalEntries; i++) {
    if (buf.readUInt32LE(ptr) !== 0x02014b50) {
      throw new Error("Invalid central directory header");
    }
    const method = buf.readUInt16LE(ptr + 10);
    const compSize = buf.readUInt32LE(ptr + 20);
    const nameLen = buf.readUInt16LE(ptr + 28);
    const extraLen = buf.readUInt16LE(ptr + 30);
    const commentLen = buf.readUInt16LE(ptr + 32);
    const localHeaderOffset = buf.readUInt32LE(ptr + 42);
    const name = buf.subarray(ptr + 46, ptr + 46 + nameLen).toString("utf8");

    const lfhNameLen = buf.readUInt16LE(localHeaderOffset + 26);
    const lfhExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lfhNameLen + lfhExtraLen;
    const raw = buf.subarray(dataStart, dataStart + compSize);

    entries[name] = method === 0 ? raw : zlib.inflateRawSync(raw);
    ptr += 46 + nameLen + extraLen + commentLen;
  }

  return entries;
}

afterEach(async () => {
  await fs.rm(resolveContentPath(`daily/${DATE_1}`), { recursive: true, force: true });
  await fs.rm(resolveContentPath(`daily/${DATE_2}`), { recursive: true, force: true });
  await fs.rm(resolveContentPath(`weeks/${WEEK}`), { recursive: true, force: true });
});

describe("exportPost", () => {
  it("exports a valid daily post and marks status: exported", async () => {
    await writeMarkdown(`daily/${DATE_1}/linkedin.md`, {
      data: {
        id: `${DATE_1}-linkedin`,
        platform: "linkedin",
        status: "draft",
        review_required: false,
        lint: { hard: [], soft: [] },
      },
      body: "\nClear ops teams measure handoffs before automating.\n",
    });

    const result = await exportPost({ date: DATE_1, channel: "linkedin" });
    expect(result.status).toBe("exported");
    expect(result.path).toBe(`daily/${DATE_1}/linkedin.md`);
    expect(result.markdown).toContain("status: exported");

    const onDisk = await readMarkdown(`daily/${DATE_1}/linkedin.md`);
    expect(onDisk.data.status).toBe("exported");
  });

  it("exports a valid week post from content/weeks/<week>/days/...", async () => {
    await writeMarkdown(`weeks/${WEEK}/days/${DATE_1}/instagram.md`, {
      data: {
        id: `${DATE_1}-instagram`,
        platform: "instagram",
        status: "reviewed",
        review_required: true,
        reviewed: true,
        lint: { hardFails: [], soft: [] },
      },
      body: "\nShort caption for Instagram.\n",
    });

    const result = await exportPost({ date: DATE_1, channel: "instagram", week: WEEK });
    expect(result.status).toBe("exported");
    expect(result.week).toBe(WEEK);
    expect(result.path).toBe(`weeks/${WEEK}/days/${DATE_1}/instagram.md`);

    const onDisk = await readMarkdown(`weeks/${WEEK}/days/${DATE_1}/instagram.md`);
    expect(onDisk.data.status).toBe("exported");
  });

  it("blocks export when body fails hard lint (emoji or em dash)", async () => {
    await writeMarkdown(`daily/${DATE_1}/linkedin.md`, {
      data: {
        id: `${DATE_1}-linkedin`,
        platform: "linkedin",
        status: "draft",
        review_required: false,
        lint: { hard: [], soft: [] },
      },
      body: "\nShipping fast 🚀 today.\n",
    });

    await expect(exportPost({ date: DATE_1, channel: "linkedin" })).rejects.toThrow(ExportBlockedError);
    const onDisk = await readMarkdown(`daily/${DATE_1}/linkedin.md`);
    expect(onDisk.data.status).toBe("draft");
  });

  it("blocks export when frontmatter lint.hardFails is non-empty", async () => {
    await writeMarkdown(`daily/${DATE_1}/facebook.md`, {
      data: {
        id: `${DATE_1}-facebook`,
        platform: "facebook",
        status: "draft",
        review_required: false,
        lint: { hardFails: ["H5-length: Too short"] },
      },
      body: "\nClean body text.\n",
    });

    await expect(exportPost({ date: DATE_1, channel: "facebook" })).rejects.toThrow(ExportBlockedError);
  });

  it("blocks export when review_required is true and reviewed is not true", async () => {
    await writeMarkdown(`daily/${DATE_1}/linkedin.md`, {
      data: {
        id: `${DATE_1}-linkedin`,
        platform: "linkedin",
        status: "draft",
        review_required: true,
        lint: { hard: [], soft: [] },
      },
      body: "\nClean healthcare post without emojis.\n",
    });

    try {
      await exportPost({ date: DATE_1, channel: "linkedin" });
      expect.fail("Expected ExportBlockedError");
    } catch (err) {
      expect(err).toBeInstanceOf(ExportBlockedError);
      expect((err as ExportBlockedError).reviewBlocked).toBe(true);
    }

    const onDisk = await readMarkdown(`daily/${DATE_1}/linkedin.md`);
    expect(onDisk.data.status).toBe("draft");
  });

  it("blocks export for an un-overridden health claim and succeeds with a deliberate per-post override", async () => {
    await writeMarkdown(`daily/${DATE_1}/linkedin.md`, {
      data: {
        id: `${DATE_1}-linkedin`,
        platform: "linkedin",
        status: "draft",
        review_required: false,
        lint: { hard: [], soft: [] },
      },
      body: "\nThis tea heals deep wounds and cured my insomnia.\n",
    });

    await expect(exportPost({ date: DATE_1, channel: "linkedin" })).rejects.toThrow(ExportBlockedError);

    await writeMarkdown(`daily/${DATE_1}/linkedin.md`, {
      data: {
        id: `${DATE_1}-linkedin`,
        platform: "linkedin",
        status: "draft",
        review_required: false,
        health_claim_override: true,
        lint: { hard: ["H4: Medical claim: \"heals deep wounds\"."], soft: [] },
      },
      body: "\nThis tea heals deep wounds and cured my insomnia.\n",
    });

    const result = await exportPost({ date: DATE_1, channel: "linkedin" });
    expect(result.status).toBe("exported");
    expect(result.softWarnings.some((w) => w.startsWith("Health claim overridden:"))).toBe(true);
  });

  it("allows health claim override via exportPost option without bypassing other hard fails", async () => {
    await writeMarkdown(`daily/${DATE_1}/linkedin.md`, {
      data: {
        id: `${DATE_1}-linkedin`,
        platform: "linkedin",
        status: "draft",
        review_required: false,
        lint: { hard: [], soft: [] },
      },
      body: "\nThis vitamin prevents heart disease.\n",
    });

    const ok = await exportPost({ date: DATE_1, channel: "linkedin", overrideHealthClaims: true });
    expect(ok.status).toBe("exported");

    await writeMarkdown(`daily/${DATE_2}/linkedin.md`, {
      data: {
        id: `${DATE_2}-linkedin`,
        platform: "linkedin",
        status: "draft",
        review_required: false,
        health_claim_override: true,
        lint: { hard: [], soft: [] },
      },
      body: "\nThis vitamin prevents heart disease \u2014 really.\n",
    });

    await expect(exportPost({ date: DATE_2, channel: "linkedin" })).rejects.toThrow(ExportBlockedError);
  });

  it("passes non-medical sentences like 'Smoking cures ham slowly' through export", async () => {
    await writeMarkdown(`daily/${DATE_1}/linkedin.md`, {
      data: {
        id: `${DATE_1}-linkedin`,
        platform: "linkedin",
        status: "draft",
        review_required: false,
        lint: { hard: [], soft: [] },
      },
      body: "\nSmoking cures ham slowly.\n",
    });

    const result = await exportPost({ date: DATE_1, channel: "linkedin" });
    expect(result.status).toBe("exported");
  });

  it("throws ExportNotFoundError for missing post and ExportValidationError for bad input", async () => {
    await expect(exportPost({ date: DATE_1, channel: "linkedin" })).rejects.toThrow(ExportNotFoundError);
    await expect(exportPost({ date: "../bad", channel: "linkedin" })).rejects.toThrow(ExportValidationError);
    await expect(exportPost({ date: DATE_1, channel: "tiktok" })).rejects.toThrow(ExportValidationError);
    await expect(exportPost({ date: DATE_1, channel: "linkedin", week: "../bad" })).rejects.toThrow(
      ExportValidationError,
    );
  });
});

describe("exportDeck", () => {
  it("collects PNGs, PDF, and alt.txt for a daily deck", async () => {
    const rendersDir = `daily/${DATE_1}/renders/linkedin`;
    await fs.mkdir(resolveContentPath(rendersDir), { recursive: true });
    await fs.writeFile(resolveContentPath(`${rendersDir}/slide-01.png`), Buffer.from("png1"));
    await fs.writeFile(resolveContentPath(`${rendersDir}/slide-02.png`), Buffer.from("png2"));
    await fs.writeFile(resolveContentPath(`${rendersDir}/deck.pdf`), Buffer.from("pdfdata"));
    await fs.writeFile(resolveContentPath(`${rendersDir}/alt.txt`), "Slide 1: Cover.\nSlide 2: Point.\n", "utf8");

    const res = await exportDeck({ date: DATE_1, channel: "linkedin" });
    expect(res.pngs).toEqual([`${rendersDir}/slide-01.png`, `${rendersDir}/slide-02.png`]);
    expect(res.pdf).toBe(`${rendersDir}/deck.pdf`);
    expect(res.altPath).toBe(`${rendersDir}/alt.txt`);
    expect(res.altText).toBe("Slide 1: Cover.\nSlide 2: Point.");

    const { buffer } = await exportDeckZipBuffer({ date: DATE_1, channel: "linkedin" });
    const entries = readZipEntries(buffer);
    expect(Object.keys(entries).sort()).toEqual(["alt.txt", "deck.pdf", "slide-01.png", "slide-02.png"]);
    expect(entries["alt.txt"].toString("utf8")).toContain("Slide 1: Cover.");
  });

  it("generates alt.txt from week deck JSON when alt.txt is not rendered on disk", async () => {
    const deckRel = `weeks/${WEEK}/days/${DATE_1}/decks/instagram-deck.json`;
    const rendersDir = `weeks/${WEEK}/days/${DATE_1}/renders/instagram`;
    await fs.mkdir(resolveContentPath(`weeks/${WEEK}/days/${DATE_1}/decks`), { recursive: true });
    await fs.mkdir(resolveContentPath(rendersDir), { recursive: true });
    await fs.writeFile(
      resolveContentPath(deckRel),
      JSON.stringify({
        slides: [
          { type: "cover", title: "Big Idea", body: "Line one\nLine two" },
          { type: "cta", title: "Follow", body: "More soon" },
        ],
      }),
      "utf8",
    );
    await fs.writeFile(resolveContentPath(`${rendersDir}/slide-01.png`), Buffer.from("png1"));

    const res = await exportDeck({ date: DATE_1, channel: "instagram", week: WEEK });
    expect(res.pdf).toBeNull();
    expect(res.altPath).toBeNull();
    expect(res.altText).toBe("Slide 1: Big Idea. Line one Line two\nSlide 2: Follow. More soon");
  });
});

describe("exportWeekZip", () => {
  it("builds a valid ZIP with README.md, exportable posts, renders, and excludes blocked posts", async () => {
    await writeMarkdown(`weeks/${WEEK}/days/${DATE_1}/linkedin.md`, {
      data: {
        id: `${DATE_1}-linkedin`,
        platform: "linkedin",
        status: "draft",
        review_required: false,
        lint: { hard: [], soft: [] },
      },
      body: "\nValid LinkedIn post for the week.\n",
    });

    await writeMarkdown(`weeks/${WEEK}/days/${DATE_1}/instagram.md`, {
      data: {
        id: `${DATE_1}-instagram`,
        platform: "instagram",
        status: "draft",
        review_required: false,
        lint: { hard: [], soft: [] },
      },
      body: "\nBlocked post \u2014 has an em dash.\n",
    });

    await writeMarkdown(`weeks/${WEEK}/days/${DATE_2}/facebook.md`, {
      data: {
        id: `${DATE_2}-facebook`,
        platform: "facebook",
        status: "draft",
        review_required: true,
        lint: { hard: [], soft: [] },
      },
      body: "\nNeeds review before export.\n",
    });

    const rendersDir = `weeks/${WEEK}/days/${DATE_1}/renders/linkedin`;
    await fs.mkdir(resolveContentPath(rendersDir), { recursive: true });
    await fs.writeFile(resolveContentPath(`${rendersDir}/slide-01.png`), Buffer.from("png-bytes"));
    await fs.writeFile(resolveContentPath(`${rendersDir}/deck.pdf`), Buffer.from("pdf-bytes"));
    await fs.writeFile(resolveContentPath(`${rendersDir}/alt.txt`), "Slide 1: Cover.", "utf8");

    const result = await exportWeekZip(WEEK);
    expect(result.exportedPosts).toHaveLength(1);
    expect(result.blockedPosts).toHaveLength(2);
    expect(result.exportedDecks).toHaveLength(1);

    const entries = readZipEntries(result.buffer);
    expect(entries["README.md"]).toBeDefined();
    expect(entries[`days/${DATE_1}/linkedin.md`]).toBeDefined();
    expect(entries[`days/${DATE_1}/instagram.md`]).toBeUndefined();
    expect(entries[`days/${DATE_2}/facebook.md`]).toBeUndefined();
    expect(entries[`days/${DATE_1}/renders/linkedin/slide-01.png`]).toEqual(Buffer.from("png-bytes"));
    expect(entries[`days/${DATE_1}/renders/linkedin/deck.pdf`]).toEqual(Buffer.from("pdf-bytes"));
    expect(entries[`days/${DATE_1}/renders/linkedin/alt.txt`].toString("utf8")).toBe("Slide 1: Cover.\n");

    const readme = entries["README.md"].toString("utf8");
    expect(readme).toContain(`# Postline Week Export: ${WEEK}`);
    expect(readme).toContain(`days/${DATE_1}/linkedin.md`);
    expect(readme).toContain(`${DATE_1} (instagram)`);
    expect(readme).toContain(`${DATE_2} (facebook)`);

    await writeMarkdown(`weeks/${WEEK}/days/${DATE_1}/linkedin.md`, {
      data: { id: `${DATE_1}-linkedin`, platform: "linkedin", status: "draft", review_required: false },
      body: "\nValid LinkedIn post for the week.\n",
    });
    await expect(exportWeekZip(WEEK, { strict: true })).rejects.toThrow(ExportBlockedError);
    const stillDraft = await readMarkdown(`weeks/${WEEK}/days/${DATE_1}/linkedin.md`);
    expect(stillDraft.data.status).toBe("draft");
  });

  it("throws ExportNotFoundError when the week folder does not exist", async () => {
    await expect(exportWeekZip("2099-W01")).rejects.toThrow(ExportNotFoundError);
  });

  it("validates ISO week 53 boundaries and interoperates with weeks.ts store", async () => {
    expect(() => assertWeek("2025-W53")).toThrow(ExportValidationError);
    expect(assertWeek("2026-W53")).toBe("2026-W53");

    await saveWeekPost({
      week: WEEK,
      date: DATE_1,
      platform: "linkedin",
      topic: "Ops",
      angle: "Measure handoffs",
      model: "openrouter/test",
      body: "Valid post created via weeks.ts store.",
      length: "medium",
      humanised: true,
      reviewRequired: false,
    });
    await saveWeekDeck(WEEK, DATE_1, "instagram", {
      deck_id: `${DATE_1}-instagram`,
      channel: "instagram",
      size: { w: 1080, h: 1350 },
      theme: "clean-light",
      colors: { bg: "#ffffff", text: "#111111", accent: "#2563eb", muted: "#6b7280" },
      styling: { corner: "rounded", card: "flat", padding: "medium" },
      icons_on: true,
      logo_on: false,
      slides: [
        { type: "cover", title: "Cover Title", body: "Cover body", icon: "sparkles" },
        { type: "point", title: "Point 1", body: "Detail 1", icon: "check" },
        { type: "point", title: "Point 2", body: "Detail 2", icon: "check" },
        { type: "point", title: "Point 3", body: "Detail 3", icon: "check" },
        { type: "point", title: "Point 4", body: "Detail 4", icon: "check" },
        { type: "point", title: "Point 5", body: "Detail 5", icon: "check" },
        { type: "cta", title: "Next Step", body: "Follow for more", icon: "arrow-right" },
      ],
    });

    const result = await exportWeekZip(WEEK);
    expect(result.exportedPosts).toHaveLength(1);
    expect(result.exportedDecks).toHaveLength(1);
    expect(result.exportedDecks[0].altText).toContain("Slide 1: Cover Title.");
    const entries = readZipEntries(result.buffer);
    expect(entries[`days/${DATE_1}/linkedin.md`]).toBeDefined();
    expect(entries[`days/${DATE_1}/renders/instagram/alt.txt`]).toBeDefined();
  });

  it("skips outdated week decks without deleting them and reports them in warnings and README", async () => {
    await saveWeekPost({
      week: WEEK,
      date: DATE_1,
      platform: "linkedin",
      topic: "Ops",
      angle: "Format switched to text",
      format: "text",
      model: "openrouter/test",
      body: "Valid text post whose deck is now outdated.",
      length: "medium",
      humanised: false,
      reviewRequired: false,
    });
    const textDeckRel = await saveWeekDeck(WEEK, DATE_1, "linkedin", {
      deck_id: `${DATE_1}-linkedin`,
      channel: "linkedin",
      size: { w: 1080, h: 1350 },
      theme: "clean-light",
      colors: { bg: "#ffffff", text: "#111111", accent: "#2563eb", muted: "#6b7280" },
      styling: { corner: "rounded", card: "flat", padding: "medium" },
      icons_on: false,
      logo_on: false,
      slides: [
        { type: "cover", title: "Old Deck", body: "Old body", icon: null },
        { type: "cta", title: "CTA", body: "Bye", icon: null },
      ],
    });

    await saveWeekPost({
      week: WEEK,
      date: DATE_1,
      platform: "instagram",
      topic: "Ops",
      angle: "Carousel post newer than deck",
      format: "carousel",
      model: "openrouter/test",
      body: "Valid carousel post updated after deck.",
      length: "medium",
      humanised: false,
      reviewRequired: false,
    });
    const staleDeckRel = await saveWeekDeck(WEEK, DATE_1, "instagram", {
      deck_id: `${DATE_1}-instagram`,
      channel: "instagram",
      size: { w: 1080, h: 1350 },
      theme: "clean-light",
      colors: { bg: "#ffffff", text: "#111111", accent: "#2563eb", muted: "#6b7280" },
      styling: { corner: "rounded", card: "flat", padding: "medium" },
      icons_on: false,
      logo_on: false,
      slides: [
        { type: "cover", title: "Stale Deck", body: "Stale body", icon: null },
        { type: "cta", title: "CTA", body: "Bye", icon: null },
      ],
    });
    const older = new Date(Date.now() - 60_000);
    await fs.utimes(resolveContentPath(staleDeckRel), older, older);

    const result = await exportWeekZip(WEEK);
    expect(result.exportedPosts).toHaveLength(2);
    expect(result.exportedDecks).toHaveLength(0);
    expect(result.skippedDecks).toHaveLength(2);
    expect(result.warnings).toHaveLength(2);

    const entries = readZipEntries(result.buffer);
    expect(entries[`days/${DATE_1}/renders/linkedin/alt.txt`]).toBeUndefined();
    expect(entries[`days/${DATE_1}/renders/instagram/alt.txt`]).toBeUndefined();

    const readme = entries["README.md"].toString("utf8");
    expect(readme).toContain("## Skipped Outdated Decks");
    expect(readme).toContain(`${DATE_1} (linkedin)`);
    expect(readme).toContain(`${DATE_1} (instagram)`);

    expect(await fs.stat(resolveContentPath(textDeckRel))).toBeDefined();
    expect(await fs.stat(resolveContentPath(staleDeckRel))).toBeDefined();
  });

  it("leaves every post status unchanged when building the ZIP fails", async () => {
    await writeMarkdown(`weeks/${WEEK}/days/${DATE_1}/linkedin.md`, {
      data: {
        id: `${DATE_1}-linkedin`,
        platform: "linkedin",
        status: "draft",
        review_required: false,
        lint: { hard: [], soft: [] },
      },
      body: "\nValid LinkedIn post that must stay draft if ZIP fails.\n",
    });

    const finalizeSpy = vi.spyOn(ZipArchive.prototype, "finalize").mockRejectedValueOnce(new Error("zip build failed"));
    try {
      await expect(exportWeekZip(WEEK)).rejects.toThrow("zip build failed");
    } finally {
      finalizeSpy.mockRestore();
    }

    const onDisk = await readMarkdown(`weeks/${WEEK}/days/${DATE_1}/linkedin.md`);
    expect(onDisk.data.status).toBe("draft");
  });

  it("leaves every post status unchanged when deck collection fails during export", async () => {
    await writeMarkdown(`weeks/${WEEK}/days/${DATE_1}/linkedin.md`, {
      data: {
        id: `${DATE_1}-linkedin`,
        platform: "linkedin",
        status: "reviewed",
        review_required: true,
        reviewed: true,
        lint: { hard: [], soft: [] },
      },
      body: "\nValid reviewed LinkedIn post.\n",
    });
    await fs.mkdir(resolveContentPath(`weeks/${WEEK}/days/${DATE_1}/decks`), { recursive: true });
    await fs.writeFile(resolveContentPath(`weeks/${WEEK}/days/${DATE_1}/decks/linkedin-deck.json`), "{bad-json", "utf8");

    await expect(exportWeekZip(WEEK)).rejects.toThrow(ExportValidationError);

    const onDisk = await readMarkdown(`weeks/${WEEK}/days/${DATE_1}/linkedin.md`);
    expect(onDisk.data.status).toBe("reviewed");
  });
});

describe("exportDeck edge cases", () => {
  it("ignores subdirectories inside renders/ and rejects malformed deck JSON", async () => {
    const rendersDir = `daily/${DATE_1}/renders/linkedin`;
    await fs.mkdir(resolveContentPath(`${rendersDir}/subdir.png`), { recursive: true });
    await fs.writeFile(resolveContentPath(`${rendersDir}/slide-01.png`), Buffer.from("png1"));

    const res = await exportDeck({ date: DATE_1, channel: "linkedin" });
    expect(res.pngs).toEqual([`${rendersDir}/slide-01.png`]);

    await fs.mkdir(resolveContentPath(`daily/${DATE_2}/decks`), { recursive: true });
    await fs.writeFile(resolveContentPath(`daily/${DATE_2}/decks/linkedin-deck.json`), "{not-json", "utf8");
    await expect(exportDeck({ date: DATE_2, channel: "linkedin" })).rejects.toThrow(ExportValidationError);
  });
});
