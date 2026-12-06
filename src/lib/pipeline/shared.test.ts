import { describe, expect, it } from "vitest";
import { HumaniseSchema, keepsNumbers, numbersIn, stripFences } from "./shared";

describe("pipeline/shared", () => {
  describe("HumaniseSchema", () => {
    it("accepts non-empty rewrite and string changes array", () => {
      const parsed = HumaniseSchema.parse({
        rewrite: "Cleaned copy.",
        changes: ["Removed filler"],
      });
      expect(parsed).toEqual({
        rewrite: "Cleaned copy.",
        changes: ["Removed filler"],
      });
    });

    it("rejects empty rewrite or non-array changes", () => {
      expect(HumaniseSchema.safeParse({ rewrite: "", changes: [] }).success).toBe(false);
      expect(HumaniseSchema.safeParse({ rewrite: "ok", changes: "none" }).success).toBe(false);
    });
  });

  describe("stripFences", () => {
    it("strips fenced blocks with or without language tags and trims whitespace", () => {
      expect(stripFences("```json\n{\"a\":1}\n```")).toBe('{"a":1}');
      expect(stripFences("  ```MARKDOWN\r\nhello world\r\n```  ")).toBe("hello world");
      expect(stripFences("```\nbare\n```")).toBe("bare");
    });

    it("leaves plain text intact while trimming outer whitespace", () => {
      expect(stripFences("  plain text  ")).toBe("plain text");
      expect(stripFences("text with ``` inside")).toBe("text with ``` inside");
    });

    it("strips an opening fence with no closing fence from truncated output", () => {
      expect(stripFences("```json\nunclosed")).toBe("unclosed");
      expect(stripFences("```json\n{\"a\":1}")).toBe('{"a":1}');
      expect(stripFences("  ```\r\nline one\nline two  ")).toBe("line one\nline two");
      expect(stripFences("```markdown\n")).toBe("");
    });
  });

  describe("numbersIn", () => {
    it("normalizes commas and trailing dots while preserving decimals", () => {
      expect(numbersIn("Saved 1,200 hours, 42.5% faster, up 10.")).toEqual(["1200", "42.5", "10"]);
      expect(numbersIn("no numbers here")).toEqual([]);
    });
  });

  describe("keepsNumbers", () => {
    it("returns true when all numbers in source appear in target", () => {
      expect(keepsNumbers("We saved 1,200 hours and 42%.", "We saved 1200 hours and 42%.")).toBe(true);
      expect(keepsNumbers("No stats here.", "Still 5 stats added.")).toBe(true);
    });

    it("returns false when any number is dropped or altered", () => {
      expect(keepsNumbers("We saved 42 hours.", "We saved many hours.")).toBe(false);
      expect(keepsNumbers("Up 10% and 20%.", "Up 10% only.")).toBe(false);
    });
  });
});
