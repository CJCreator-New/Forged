import { describe, expect, it } from "vitest";
import { parseLogMarkdown, updateLogMarkdown } from "./log-codec";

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

  it("updateLogMarkdown preserves headings, prose, extra columns, and column order", () => {
    const existing = [
      "# My Q3 Notes",
      "",
      "Keep this intro paragraph intact.",
      "",
      "| post_id | notes | reach | date | platform | topic | format | length | variant | minutes | edit_rating | followers | campaign |",
      "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
      "| 2099-07-14-linkedin | Great hook \\| keep | 500 | 2099-07-14 | linkedin | AI | text | medium | 1 | 10 | as-is | 5 | Q3 |",
      "",
      "## Follow-up",
      "- Try a carousel next week.",
      "",
    ].join("\n");

    const updated = updateLogMarkdown(existing, [
      {
        date: "2099-07-14",
        post_id: "2099-07-14-linkedin",
        platform: "linkedin",
        topic: "AI",
        format: "text",
        length: "medium",
        variant: 1,
        minutes: 10,
        edit_rating: "as-is",
        reach: 1200,
        followers: 12,
      },
      {
        date: "2099-07-15",
        post_id: "2099-07-15-instagram",
        platform: "instagram",
        topic: "Design",
        format: "carousel",
        length: "short",
        variant: 1,
        minutes: null,
        edit_rating: null,
        reach: 300,
        followers: null,
      },
    ]);

    expect(updated).toContain("# My Q3 Notes\n\nKeep this intro paragraph intact.\n");
    expect(updated).toContain("## Follow-up\n- Try a carousel next week.\n");
    expect(updated).toContain(
      "| post_id | notes | reach | date | platform | topic | format | length | variant | minutes | edit_rating | followers | campaign |",
    );
    expect(updated).toContain(
      "| 2099-07-14-linkedin | Great hook \\| keep | 1200 | 2099-07-14 | linkedin | AI | text | medium | 1 | 10 | as-is | 12 | Q3 |",
    );
    expect(updated).toContain(
      "| 2099-07-15-instagram |  | 300 | 2099-07-15 | instagram | Design | carousel | short | 1 |  |  |  |  |",
    );
  });

  it("updateLogMarkdown appends the table when existing markdown has prose and no table", () => {
    const existing = "# Personal Notes\n\nSome prose.\n";
    const updated = updateLogMarkdown(existing, [
      {
        date: "2099-07-14",
        post_id: "2099-07-14-linkedin",
        platform: "linkedin",
        topic: "AI",
        format: "text",
        length: "medium",
        variant: 1,
        minutes: null,
        edit_rating: null,
        reach: 100,
        followers: null,
      },
    ]);

    expect(updated.startsWith("# Personal Notes\n\nSome prose.\n\n| date | post_id |")).toBe(true);
    expect(updated).toContain("| 2099-07-14 | 2099-07-14-linkedin |");
  });
});
