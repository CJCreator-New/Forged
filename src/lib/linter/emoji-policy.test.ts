import { describe, expect, it } from "vitest";
import { hasEmoji } from "./index";

const STILL_BLOCKED = ["‼", "⁉", "♥", "ℹ", "↩", "▪", "⬆", "〰"];
const TEXT_SYMBOLS = ["©", "®", "™", "↔", "↕"];

describe("emoji policy", () => {
  it.each(STILL_BLOCKED)("%s stays blocked", (ch) => {
    expect(hasEmoji(`Post ${ch} body`)).toBe(true);
  });
  it.each(TEXT_SYMBOLS)("%s is text, unless written with the emoji selector", (ch) => {
    expect(hasEmoji(`Postline ${ch} 2026`)).toBe(false);
    expect(hasEmoji(`Postline ${ch}️ 2026`)).toBe(true);
  });
});
