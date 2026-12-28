import { describe, expect, it } from "vitest";
import {
  diffLineClass,
  diffLineMark,
  diffLineWord,
  draftMeta,
  errMsg,
  exportedPath,
  initialVariants,
  LENGTH_OPTIONS,
  lengthLabel,
  RATING_OPTIONS,
  shouldLoadSavedVariants,
  str,
} from "./result-card-model";
import type { VariantItem } from "./helpers";

const variant = (variant_index: number): VariantItem => ({
  variant_index,
  hook: `Hook ${variant_index}`,
  body: `Body ${variant_index}`,
  lint: { hard: [], soft: [], passed: true },
});

describe("result card model", () => {
  it("derives initial variants from a list", () => {
    const init = initialVariants({ variants: [variant(2), variant(3)] });
    expect(init.list.map((v) => v.variant_index)).toEqual([2, 3]);
    expect(init.count).toBe(2);
    expect(init.selected).toBe(2);
    expect(init.note).toBe("");
  });

  it("prefers the saved selected variant index", () => {
    expect(initialVariants({ variants: [variant(1), variant(2)], selected_variant_index: 2 }).selected).toBe(2);
  });

  it("explains variants saved as a count only", () => {
    const init = initialVariants({ variants: 3 });
    expect(init.list).toEqual([]);
    expect(init.count).toBe(3);
    expect(init.selected).toBeNull();
    expect(init.note).toBe('3 variant(s) were saved with this draft. Select "Variants" to make a fresh set to compare.');
    expect(initialVariants({ variants: 0 }).note).toBe("");
  });

  it("loads saved variants only when a count exists without a list", () => {
    expect(shouldLoadSavedVariants(0, 2, "2026-11-28", "daily/x.md")).toBe(true);
    expect(shouldLoadSavedVariants(2, 2, "2026-11-28", "daily/x.md")).toBe(false);
    expect(shouldLoadSavedVariants(0, 0, "2026-11-28", "daily/x.md")).toBe(false);
    expect(shouldLoadSavedVariants(0, 2, "", "daily/x.md")).toBe(false);
    expect(shouldLoadSavedVariants(0, 2, "2026-11-28", "")).toBe(false);
  });

  it("offers whole ratings from 1 to 5, each with a plain label", () => {
    expect(RATING_OPTIONS.map((o) => o.value)).toEqual([1, 2, 3, 4, 5]);
    expect(RATING_OPTIONS[0].label).toBe("Heavy rewrite");
    expect(RATING_OPTIONS[4].label).toBe("Ready as-is");
  });

  it("labels lengths and falls back to the raw value", () => {
    expect(LENGTH_OPTIONS.map((o) => o.value)).toEqual(["short", "medium", "long"]);
    expect(lengthLabel("medium")).toBe("Medium");
    expect(lengthLabel("long")).toBe("Long");
  });

  it("describes a draft by length, size and variant", () => {
    expect(draftMeta("medium", 283, 1)).toBe("Medium length · 283 characters · Variant 1");
    expect(draftMeta("short", 1, null)).toBe("Short length · 1 character");
    expect(draftMeta("long", 0, null)).toBe("Long length · 0 characters");
  });

  it("formats the export path", () => {
    expect(exportedPath("exports/post.md")).toBe("content/exports/post.md");
    expect(exportedPath(undefined)).toBe("");
  });

  it("styles diff lines by type", () => {
    expect(diffLineMark("removed")).toBe("-");
    expect(diffLineMark("added")).toBe("+");
    expect(diffLineMark("same")).toBe(" ");
    expect(diffLineClass("removed")).toContain("danger");
    expect(diffLineClass("added")).toContain("success");
    expect(diffLineClass("same")).toBe("text-muted");
    expect(diffLineWord("removed")).toBe("Removed: ");
    expect(diffLineWord("added")).toBe("Added: ");
    expect(diffLineWord("same")).toBe("");
  });

  it("falls back for non-string values and missing errors", () => {
    expect(str("a", "b")).toBe("a");
    expect(str(1, "b")).toBe("b");
    expect(errMsg({ error: "Boom" })).toBe("Boom");
    expect(errMsg({ error: "" })).toBe("Something went wrong.");
  });
});
