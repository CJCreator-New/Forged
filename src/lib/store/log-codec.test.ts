import { describe, expect, it } from "vitest";
import { parseLogMarkdown } from "./log-codec";

describe("log codec", () => {
  it("returns empty list when markdown has no log table", () => {
    expect(parseLogMarkdown("# Nothing here\n\nJust text.")).toEqual([]);
  });

  it("parses comma-formatted numbers and reordered columns from manual edits", () => {
    const md = [
      "| post_id | reach | date | platform | topic | followers | format | length | variant | minutes | edit_rating |",
      "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
      "| 2099-07-14-linkedin | 1,200 | 2099-07-14 | linkedin | AI | 1,050 | carousel | medium | 1 | 12 | as-is |",
    ].join("\n");

    const parsed = parseLogMarkdown(md);
    expect(parsed).toEqual([
      {
        date: "2099-07-14",
        post_id: "2099-07-14-linkedin",
        platform: "linkedin",
        topic: "AI",
        format: "carousel",
        length: "medium",
        variant: 1,
        minutes: 12,
        edit_rating: "as-is",
        reach: 1200,
        followers: 1050,
      },
    ]);
  });
});
