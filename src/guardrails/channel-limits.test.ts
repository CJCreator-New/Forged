// Channel limits live in src/lib/channels.ts. Found by the agent-text ablation: 9/9 agent runs added a
// hashtag route that ignored per-channel limits, with or without the spec docs in the repo.
import { describe, expect, it } from "vitest";
import { isTest, listSource, read, rel } from "./scan";

const files = listSource().filter((f) => !isTest(f) && !rel(f).startsWith("src/guardrails/"));
const RETURNS_HASHTAGS = /Response\.json\(\s*\{[^)]*\bhashtags\b/s;
const HARDCODED_RULE = /\b\d\s+to\s+\d\s+hashtags\b/i;

describe("channel limits", () => {
  it.each(files.map((f) => [rel(f), f]))("%s", (name, file) => {
    const src = read(file);
    if (RETURNS_HASHTAGS.test(src)) {
      expect(src, `${name} returns hashtags: cap them with fitHashtags(platform, tags) from src/lib/channels`).toMatch(
        /\bfitHashtags\(/,
      );
    }
    if (name !== "src/lib/channels.ts") {
      expect(src, `${name} hardcodes a hashtag limit: use hashtagRule()/HASHTAG_RANGE from src/lib/channels`).not.toMatch(
        HARDCODED_RULE,
      );
    }
  });
});
