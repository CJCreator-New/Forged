import { describe, expect, it } from "vitest";
import { isTest, listSource, read, rel } from "./scan";

const files = listSource().filter((f) => !isTest(f) && !rel(f).startsWith("src/guardrails/"));
const RETURNS_HASHTAGS = /Response\.json\(\s*\{[^)]*\bhashtags\b/;
const HARDCODED_RULE = /\b\d\s+to\s+\d\s+hashtags\b/i;

describe("channel limits", () => {
  it.each(files.map((f) => [rel(f), f]))("%s", (name, file) => {
    const src = read(file);
    if (RETURNS_HASHTAGS.test(src)) {
      expect(src, `${name} returns hashtags without a cap: pass them through fitHashtags(platform, tags) from src/lib/channels.ts before Response.json (ADR 0005 rule 1)`).toMatch(
        /\bfitHashtags\(/,
      );
    }
    if (name !== "src/lib/channels.ts") {
      expect(src, `${name} hardcodes a hashtag limit: replace the number with hashtagRule(platform) or HASHTAG_RANGE from src/lib/channels.ts (ADR 0005 rule 1)`).not.toMatch(
        HARDCODED_RULE,
      );
    }
  });
});
