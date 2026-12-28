import { describe, expect, it } from "vitest";
import { countLabel, parseGuide, splitInline } from "./guide";

describe("parseGuide", () => {
  it("turns headings and bullets into blocks", () => {
    expect(parseGuide("# Voice\n\n## Tone\n- Clear, direct, curious.\n- Short.\n\n## Never use\n- Emojis\n")).toEqual([
      { kind: "heading", level: 1, text: "Voice" },
      { kind: "heading", level: 2, text: "Tone" },
      { kind: "list", ordered: false, items: ["Clear, direct, curious.", "Short."] },
      { kind: "heading", level: 2, text: "Never use" },
      { kind: "list", ordered: false, items: ["Emojis"] },
    ]);
  });

  it("keeps paragraph line breaks and separates paragraphs on blank lines", () => {
    expect(parseGuide("First line\nsecond line\n\nNew tone: warm.")).toEqual([
      { kind: "paragraph", text: "First line\nsecond line" },
      { kind: "paragraph", text: "New tone: warm." },
    ]);
  });

  it("handles numbered lists, wrapped items, quotes and Windows line endings", () => {
    expect(parseGuide("1. One\r\n2) Two\r\n   continued\r\n\r\n> Quoted\r\n> again\r\n* Bullet")).toEqual([
      { kind: "list", ordered: true, items: ["One", "Two continued"] },
      { kind: "quote", text: "Quoted\nagain" },
      { kind: "list", ordered: false, items: ["Bullet"] },
    ]);
  });

  it("starts a new list when the list type changes", () => {
    expect(parseGuide("- a\n1. b")).toEqual([
      { kind: "list", ordered: false, items: ["a"] },
      { kind: "list", ordered: true, items: ["b"] },
    ]);
  });

  it("preserves starting numbers and splits non-consecutive numbered lists", () => {
    expect(parseGuide("3. Third\n4. Fourth\n\n1. One\n5. Five")).toEqual([
      { kind: "list", ordered: true, start: 3, items: ["Third", "Fourth"] },
      { kind: "list", ordered: true, items: ["One"] },
      { kind: "list", ordered: true, start: 5, items: ["Five"] },
    ]);
  });

  it("caps heading depth at 3 and drops closing hashes", () => {
    expect(parseGuide("##### Deep ##")).toEqual([{ kind: "heading", level: 3, text: "Deep" }]);
  });

  it("keeps fenced text verbatim, even when the fence is never closed", () => {
    expect(parseGuide("```\n# not a heading\n- not a list\n```\nAfter")).toEqual([
      { kind: "code", text: "# not a heading\n- not a list" },
      { kind: "paragraph", text: "After" },
    ]);
    expect(parseGuide("~~~\nopen")).toEqual([{ kind: "code", text: "open" }]);
  });

  it("returns nothing for an empty or blank file", () => {
    expect(parseGuide("")).toEqual([]);
    expect(parseGuide(" \n\n")).toEqual([]);
  });

  it("never loses text: a hash without a space stays a paragraph", () => {
    expect(parseGuide("#hashtag")).toEqual([{ kind: "paragraph", text: "#hashtag" }]);
  });
});

describe("splitInline", () => {
  it("marks bold and code spans and leaves the rest as text", () => {
    expect(splitInline("Use **short** lines and `→` chains")).toEqual([
      { kind: "text", text: "Use " },
      { kind: "strong", text: "short" },
      { kind: "text", text: " lines and " },
      { kind: "code", text: "→" },
      { kind: "text", text: " chains" },
    ]);
  });

  it("leaves unmatched markers as written", () => {
    expect(splitInline("2 ** 3 and a ` tick")).toEqual([{ kind: "text", text: "2 ** 3 and a ` tick" }]);
    expect(splitInline("")).toEqual([]);
  });
});

describe("countLabel", () => {
  it("picks singular or plural and groups thousands", () => {
    expect(countLabel(1, "character", "characters")).toBe("1 character");
    expect(countLabel(1932, "character", "characters")).toBe("1,932 characters");
    expect(countLabel(0, "character", "characters")).toBe("0 characters");
  });
});
