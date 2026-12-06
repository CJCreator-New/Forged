import { existsSync, promises as fs } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { validateDeck } from "../deck";
import { resolveContentPath } from "./paths";
import { deckPath, saveDeck } from "./decks";
import { writeFileAtomic } from "./atomic";

vi.mock("./atomic", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./atomic")>();
  return { ...actual, writeFileAtomic: vi.fn(actual.writeFileAtomic) };
});

const DATE = "2099-12-30";

function makeDeck() {
  const slides = Array.from({ length: 7 }, (_, i) => ({
    type: i === 0 ? "cover" : i === 6 ? "cta" : "point",
    title: `Slide ${i + 1}`,
    body: "",
    icon: null,
  }));
  const r = validateDeck({
    deck_id: "d",
    channel: "linkedin",
    size: { w: 1080, h: 1350 },
    theme: "clean-light",
    colors: { bg: "#ffffff", text: "#111111", accent: "#2563eb", muted: "#6b7280" },
    styling: { corner: "rounded", card: "flat", padding: "medium" },
    icons_on: false,
    logo_on: false,
    slides,
  });
  if (!r.ok) throw new Error(r.errors.join(" "));
  return r.deck;
}

afterEach(async () => {
  await fs.rm(resolveContentPath(`daily/${DATE}`), { recursive: true, force: true });
});

describe("saveDeck", () => {
  it("writes the deck and returns the relative path", async () => {
    const rel = await saveDeck(DATE, "linkedin", makeDeck());
    expect(rel).toBe(`daily/${DATE}/decks/linkedin-deck.json`);
    expect(existsSync(resolveContentPath(rel))).toBe(true);
  });

  it("refuses to overwrite and leaves the file unchanged", async () => {
    await saveDeck(DATE, "linkedin", makeDeck());
    const before = await fs.readFile(resolveContentPath(deckPath(DATE, "linkedin")), "utf8");
    await expect(saveDeck(DATE, "linkedin", { ...makeDeck(), deck_id: "other" })).rejects.toThrow(/already exists/);
    expect(await fs.readFile(resolveContentPath(deckPath(DATE, "linkedin")), "utf8")).toBe(before);
  });

  it("rejects a bad channel or date", async () => {
    await expect(saveDeck(DATE, "tiktok", makeDeck())).rejects.toThrow();
    await expect(saveDeck("../x", "linkedin", makeDeck())).rejects.toThrow();
  });

  it("writes through writeFileAtomic so a failed write leaves no partial file", async () => {
    vi.mocked(writeFileAtomic).mockRejectedValueOnce(new Error("disk full"));
    await expect(saveDeck(DATE, "instagram", makeDeck())).rejects.toThrow(/disk full/);
    expect(existsSync(resolveContentPath(deckPath(DATE, "instagram")))).toBe(false);
    const rel = await saveDeck(DATE, "instagram", makeDeck());
    expect(vi.mocked(writeFileAtomic)).toHaveBeenLastCalledWith(
      resolveContentPath(rel),
      `${JSON.stringify(makeDeck(), null, 2)}\n`,
    );
  });
});
