import { describe, expect, it } from "vitest";
import { HASHTAG_RANGE, fitHashtags, hashtagRule } from "./channels";

const many = ["#ai", "ops", "#Product", "#product", "#hr 🚀", "", "#tech", "#data", "#lead"];

describe("channel spec", () => {
  it.each(Object.keys(HASHTAG_RANGE) as (keyof typeof HASHTAG_RANGE)[])("fitHashtags caps %s at its max", (p) => {
    const out = fitHashtags(p, many);
    expect(out.length).toBe(HASHTAG_RANGE[p].max);
    for (const t of out) expect(t).toMatch(/^#[\p{L}\p{N}_]+$/u);
  });
  it("normalises, de-duplicates case-insensitively and drops empties", () => {
    expect(fitHashtags("instagram", ["ops", "#Ops", "", "#hr 🚀"])).toEqual(["#ops", "#hr"]);
  });
  it("renders the prompt rule from the same numbers", () => {
    expect(hashtagRule("instagram")).toBe("3 to 5 hashtags");
  });
});
