import { existsSync, promises as fs } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const flagState = vi.hoisted(() => ({ carousel: true }));

vi.mock("../gateway", () => ({ callModel: vi.fn(), callJson: vi.fn() }));
vi.mock("../features/flags", () => ({ carouselRender: () => flagState.carousel }));

import { callModel } from "../gateway";
import { resolveContentPath } from "../store/paths";
import { validateDeck } from "../deck";
import { generateDeck, generateDeckSlides } from "./deck";

const mCallModel = vi.mocked(callModel);

const DATE = "2099-12-29";
const FILE = () => resolveContentPath(`daily/${DATE}/decks/linkedin-deck.json`);
const ANGLE = "Ops teams lose 42 hours a week to handoffs";
const input = { date: DATE, topic: "Ops", angle: ANGLE, pillar: "Operations", channel: "linkedin" as const };

function slides(over: Record<number, object> = {}) {
  return Array.from({ length: 8 }, (_, i) => ({
    type: i === 0 ? "cover" : i === 7 ? "cta" : "point",
    title: `Slide ${i + 1}`,
    body: "Line one\nLine two",
    icon: "clock",
    ...(over[i] ?? {}),
  }));
}
const reply = (text: string) => ({
  text,
  model: "test/slides",
  usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
  attempts: ["test/slides"],
});
const good = (over: Record<number, object> = {}) => reply(JSON.stringify({ slides: slides(over) }));

beforeEach(() => {
  flagState.carousel = true;
  mCallModel.mockReset();
  vi.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(async () => {
  vi.restoreAllMocks();
  await fs.rm(resolveContentPath(`daily/${DATE}`), { recursive: true, force: true });
});

describe("generateDeck", () => {
  it("makes no model call when the carousel switch is off", async () => {
    flagState.carousel = false;
    const r = await generateDeck(input);
    expect(r).toEqual({ skipped: true, reason: "carousel_render is off" });
    expect(mCallModel).not.toHaveBeenCalled();
    expect(existsSync(FILE())).toBe(false);
  });

  it("saves a valid deck on the first try", async () => {
    mCallModel.mockResolvedValueOnce(good());
    const r = await generateDeck({ ...input, iconsOn: true });
    if (r.skipped || !("deck" in r)) throw new Error("expected a saved deck");
    expect(r.attempts).toBe(1);
    expect(r.path).toBe(`daily/${DATE}/decks/linkedin-deck.json`);
    const saved = JSON.parse(await fs.readFile(FILE(), "utf8"));
    expect(validateDeck(saved).ok).toBe(true);
    expect(saved.slides[1].icon).toBe("clock");
    expect(mCallModel.mock.calls[0][0]).toBe("slides");
  });

  it("sets icons to null when icons are off", async () => {
    mCallModel.mockResolvedValueOnce(good());
    const r = await generateDeck(input);
    if (r.skipped || !("deck" in r)) throw new Error("expected a saved deck");
    expect(r.deck.slides.every((s) => s.icon === null)).toBe(true);
  });

  it("retries once with plain-English errors, never the raw model text", async () => {
    const RAW = "RAW_MODEL_GARBAGE_12345";
    mCallModel.mockResolvedValueOnce(reply(RAW)).mockResolvedValueOnce(good());
    const r = await generateDeck(input);
    if (r.skipped || !("deck" in r)) throw new Error("expected a saved deck");
    expect(r.attempts).toBe(2);
    expect(mCallModel).toHaveBeenCalledTimes(2);
    const retryUser = mCallModel.mock.calls[1][1].user;
    expect(retryUser).toContain("not valid JSON");
    expect(retryUser).not.toContain(RAW);
  });

  it("returns an error and saves nothing after two invalid answers", async () => {
    mCallModel.mockResolvedValue(reply("nope"));
    const r = await generateDeck(input);
    expect(r.skipped).toBe(false);
    expect("error" in r).toBe(true);
    if ("error" in r) expect(r.attempts).toBe(2);
    expect(mCallModel).toHaveBeenCalledTimes(2);
    expect(existsSync(FILE())).toBe(false);
  });

  it("rejects a stat slide whose number is not in the angle, then accepts one that is", async () => {
    mCallModel
      .mockResolvedValueOnce(good({ 3: { type: "stat", title: "73%" } }))
      .mockResolvedValueOnce(good({ 3: { type: "stat", title: "42 hours" } }));
    const r = await generateDeck(input);
    if (r.skipped || !("deck" in r)) throw new Error("expected a saved deck");
    expect(r.attempts).toBe(2);
    expect(mCallModel.mock.calls[1][1].user).toContain("stat slide");
  });

  it("fails when the stat number is wrong both times", async () => {
    mCallModel.mockResolvedValue(good({ 3: { type: "stat", title: "73%" } }));
    const r = await generateDeck(input);
    expect("error" in r).toBe(true);
    expect(existsSync(FILE())).toBe(false);
  });

  it("refuses before any model call when the deck file exists", async () => {
    await fs.mkdir(resolveContentPath(`daily/${DATE}/decks`), { recursive: true });
    await fs.writeFile(FILE(), "{}", "utf8");
    await expect(generateDeck(input)).rejects.toThrow(/already exists/);
    expect(mCallModel).not.toHaveBeenCalled();
    expect(await fs.readFile(FILE(), "utf8")).toBe("{}");
  });
});

describe("generateDeckSlides", () => {
  it("uses the given voice, writes nothing and takes metadata from code, not the model", async () => {
    const hostile = { channel: "instagram", theme: "evil", deck_id: "x", slides: slides() };
    mCallModel.mockResolvedValueOnce(reply(JSON.stringify(hostile)));
    const r = await generateDeckSlides({ ...input, theme: "clean-light", logoOn: true }, "VOICE_MARKER");
    if (!("deck" in r)) throw new Error("expected a deck");
    expect(r).toMatchObject({ model: "test/slides", attempts: 1, notes: [] });
    expect(r.deck).toMatchObject({ deck_id: `${DATE}-linkedin`, channel: "linkedin", theme: "clean-light", logo_on: true });
    expect(mCallModel.mock.calls[0][1].system).toContain("VOICE_MARKER");
    expect(mCallModel.mock.calls[0][1].user).not.toContain("theme");
    expect(existsSync(FILE())).toBe(false);
  });

  it("returns errors with retry notes after two invalid answers", async () => {
    mCallModel.mockResolvedValue(reply("nope"));
    const r = await generateDeckSlides(input, "v");
    expect(r).toMatchObject({ attempts: 2, notes: ["retry_used", "deck_invalid"] });
    expect("errors" in r && r.errors.length > 0).toBe(true);
  });

  it("propagates a gateway failure to the caller", async () => {
    mCallModel.mockRejectedValueOnce(new Error("down"));
    await expect(generateDeckSlides(input, "v")).rejects.toThrow("down");
  });

  it("includes the topic in the prompt sent to the model", async () => {
    mCallModel.mockResolvedValueOnce(good());
    const r = await generateDeckSlides({ ...input, topic: "Weekly planning rituals" }, "v");
    if (!("deck" in r)) throw new Error("expected a deck");
    const prompt = mCallModel.mock.calls[0][1].user;
    expect(prompt).toContain("<topic>\nWeekly planning rituals\n</topic>");
    expect(mCallModel.mock.calls[0][1].system).toContain("<topic>");
  });

  it("accepts a stat slide whose number comes from the topic", async () => {
    mCallModel.mockResolvedValueOnce(good({ 3: { type: "stat", title: "15 minutes" } }));
    const r = await generateDeckSlides({ ...input, topic: "15 minutes of daily ops review" }, "v");
    if (!("deck" in r)) throw new Error("expected a deck");
    expect(r.attempts).toBe(1);
  });
});
