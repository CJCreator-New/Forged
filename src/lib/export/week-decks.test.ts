import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ZipArchive } from "archiver";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../features/flags", () => ({
  carouselRender: () => true,
  logo: () => ({ enabled: false, corner: "top-right", size: "small", opacity: 1, all_slides: false }),
}));

const page = vi.hoisted(() => ({
  setContent: async () => {},
  setViewportSize: async () => {},
  screenshot: vi.fn(),
  pdf: async () => {},
  close: async () => {},
}));
vi.mock("playwright", () => ({ chromium: { launch: async () => ({ newPage: async () => page, close: async () => {} }) } }));

import { closeBrowserPool, renderDeck } from "../render/render";
import { sampleDeck } from "../render/fixtures";
import { readMarkdown } from "../store/markdown";
import { resolveContentPath } from "../store/paths";
import { saveWeekDeck, saveWeekPost, updateWeekPost } from "../store/weeks";
import { exportPost, exportWeekZip } from "./index";

const WEEK = "2099-W48";
const DATE = "2099-11-24";
const DAY = `weeks/${WEEK}/days/${DATE}`;
const POST = `${DAY}/instagram.md`;
const DECK = `${DAY}/instagram-deck.json`;
const RENDERS = `${DAY}/renders/instagram`;
const BODY = "The caption the deck was made for.";

let root: string;
const abs = (rel: string) => resolveContentPath(rel);
const savePost = (body = BODY) =>
  saveWeekPost({
    week: WEEK,
    date: DATE,
    platform: "instagram",
    topic: "Ops",
    angle: "Handoffs",
    format: "carousel",
    model: "openrouter/test",
    body,
    length: "medium",
    humanised: false,
  });
const saveDeck = (title?: string) => {
  const deck = sampleDeck("instagram");
  if (title) deck.slides[1].title = title;
  return saveWeekDeck(WEEK, DATE, "instagram", deck, { overwrite: true, postBody: BODY });
};
const render = () => renderDeck({ date: DATE, week: WEEK, deck: JSON.parse(fs.readFileSync(abs(DECK), "utf8")) });
const age = (rel: string) => fs.utimesSync(abs(rel), new Date(1), new Date(1));

beforeEach(async () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "postline-week-decks-"));
  fs.mkdirSync(path.join(root, "content"));
  fs.cpSync(path.resolve("templates"), path.join(root, "templates"), { recursive: true });
  vi.spyOn(process, "cwd").mockReturnValue(root);
  page.screenshot.mockImplementation(async (opts: { path: string }) => fs.writeFileSync(opts.path, "png"));
  await savePost();
  await saveDeck();
});

afterEach(async () => {
  await closeBrowserPool();
  vi.restoreAllMocks();
  fs.rmSync(root, { recursive: true, force: true });
});

describe("week ZIP decks follow the post text, not file times", () => {
  it("exports the same deck twice in a row and after rating, status and review changes", async () => {
    await render();
    expect((await exportWeekZip(WEEK)).exportedDecks).toHaveLength(1);
    age(DECK);
    expect((await exportWeekZip(WEEK)).exportedDecks).toHaveLength(1);
    await updateWeekPost(WEEK, DATE, "instagram", { edit_rating: 4, status: "reviewed", review_required: true });
    await exportPost({ week: WEEK, date: DATE, channel: "instagram" });
    age(DECK);
    const last = await exportWeekZip(WEEK);
    expect(last.exportedDecks).toHaveLength(1);
    expect(last.exportedDecks[0].pngs).toHaveLength(7);
    expect(last.warnings).toEqual([]);
  });

  it("skips a deck once the post text changes, by a hand edit or a saved edit, and keeps the file", async () => {
    fs.writeFileSync(abs(POST), fs.readFileSync(abs(POST), "utf8").replace(BODY, "A caption edited by hand."));
    age(POST);
    const byHand = await exportWeekZip(WEEK);
    expect(byHand.exportedDecks).toHaveLength(0);
    expect(byHand.skippedDecks[0].reason).toContain("post text changed");
    await savePost("A regenerated caption.");
    expect((await exportWeekZip(WEEK)).skippedDecks).toHaveLength(1);
    expect(fs.existsSync(abs(DECK))).toBe(true);
  });

  it("does not count a line ending change as a text change", async () => {
    fs.writeFileSync(abs(POST), fs.readFileSync(abs(POST), "utf8").replace(/\n/g, "\r\n"));
    expect((await exportWeekZip(WEEK)).exportedDecks).toHaveLength(1);
  });

  it("exports an old deck that has no stored hash, with a warning in the reply and the README", async () => {
    await saveWeekDeck(WEEK, DATE, "instagram", sampleDeck("instagram"), { overwrite: true });
    age(DECK);
    const res = await exportWeekZip(WEEK);
    expect(res.exportedDecks).toHaveLength(1);
    expect(res.warnings).toEqual([expect.stringContaining("could not check")]);
    expect(res.readme).toContain(res.warnings[0]);
  });
});

describe("week ZIP renders follow the deck JSON", () => {
  it("skips images made from an older deck and keeps them", async () => {
    await render();
    await saveDeck("A new second slide");
    age(DECK);
    const res = await exportWeekZip(WEEK);
    expect(res.exportedDecks).toHaveLength(0);
    expect(res.skippedDecks[0].reason).toContain("older version of the slides");
    expect(fs.existsSync(abs(`${RENDERS}/slide-01.png`))).toBe(true);
  });

  it("checks renders made before the marker existed by their alt text", async () => {
    await render();
    fs.rmSync(abs(`${RENDERS}/deck-hash.txt`));
    const same = await exportWeekZip(WEEK);
    expect(same.exportedDecks).toHaveLength(1);
    expect(same.warnings).toEqual([]);

    fs.appendFileSync(abs(`${RENDERS}/alt.txt`), "A note added by hand.\n");
    const edited = await exportWeekZip(WEEK);
    expect(edited.exportedDecks).toHaveLength(1);
    expect(edited.warnings).toEqual([expect.stringContaining("could not check")]);

    await saveDeck("A new second slide");
    expect((await exportWeekZip(WEEK)).exportedDecks).toHaveLength(0);
  });
});

describe("week ZIP status write", () => {
  const duringExport = (change: () => Promise<unknown>) => {
    const finalize = ZipArchive.prototype.finalize;
    vi.spyOn(ZipArchive.prototype, "finalize").mockImplementationOnce(async function (this: ZipArchive) {
      await change();
      return finalize.call(this);
    });
  };

  it("keeps a text edit saved during the export, leaves its status and warns", async () => {
    duringExport(() => updateWeekPost(WEEK, DATE, "instagram", { body: "Edited meanwhile." }));
    const res = await exportWeekZip(WEEK);
    const doc = await readMarkdown(POST);
    expect(doc.body.trim()).toBe("Edited meanwhile.");
    expect(doc.data.status).toBe("draft");
    expect(res.changedDuringExport).toEqual([POST]);
    expect(res.warnings.join(" ")).toContain("changed during the export");
  });

  it("keeps a rating saved during the export and still marks the post exported", async () => {
    duringExport(() => updateWeekPost(WEEK, DATE, "instagram", { edit_rating: 5 }));
    await exportWeekZip(WEEK);
    expect((await readMarkdown(POST)).data).toMatchObject({ status: "exported", edit_rating: 5 });
  });
});
