import { describe, expect, it } from "vitest";
import { PostFrontmatterSchema, parsePostFrontmatter } from "./post";

const full = {
  id: "2099-01-05-linkedin",
  week: "2099-W02",
  platform: "linkedin",
  status: "draft",
  topic: "AI",
  angle: "Ops teams automate the wrong step",
  format: "text",
  model: "test/model",
  created: "2099-01-05T10:00:00.000Z",
  edit_rating: null,
  review_required: false,
  lint: { hard: [], soft: ["S1: soft"] },
  variant_index: 1,
  selected: true,
  length: "medium",
  humanised: false,
  rendered: false,
};

describe("PostFrontmatterSchema", () => {
  it("accepts the frontmatter the store writes", () => {
    expect(parsePostFrontmatter(full)).toEqual(full);
  });

  it("loads older files that lack most fields", () => {
    expect(parsePostFrontmatter({ id: "x", platform: "facebook" })).toEqual({ id: "x", platform: "facebook" });
    expect(parsePostFrontmatter(undefined)).toEqual({});
  });

  it("keeps legacy values and unknown keys untouched", () => {
    const legacy = {
      length: "standard",
      edit_rating: 3,
      created: new Date("2099-01-05T00:00:00Z"),
      lint: { hardFails: [{ id: "H1", message: "too long" }] },
      custom_note: "kept",
    };
    expect(parsePostFrontmatter(legacy)).toEqual(legacy);
  });

  it("accepts week edit ratings and every status", () => {
    for (const status of ["draft", "reviewed", "rendered", "exported"]) {
      expect(PostFrontmatterSchema.safeParse({ status, edit_rating: "light" }).success).toBe(true);
    }
  });

  it("rejects an invalid status with the file named", () => {
    expect(PostFrontmatterSchema.safeParse({ status: "published" }).success).toBe(false);
    expect(() => parsePostFrontmatter({ status: "published" }, "daily/2099-01-05/linkedin.md")).toThrow(
      /content\/daily\/2099-01-05\/linkedin\.md: status/,
    );
  });

  it("rejects an unknown platform and a bad length", () => {
    expect(PostFrontmatterSchema.safeParse({ platform: "tiktok" }).success).toBe(false);
    expect(PostFrontmatterSchema.safeParse({ length: "huge" }).success).toBe(false);
  });

  it("reads null and numeric free-text fields as strings", () => {
    expect(parsePostFrontmatter({ topic: null, angle: 42 }, "daily/2099-01-05/linkedin.md")).toEqual({
      topic: "",
      angle: "42",
    });
    expect(parsePostFrontmatter({ topic: 2026, angle: null })).toEqual({ topic: "2026", angle: "" });
  });

  it("keeps enum fields strict with the file named", () => {
    for (const bad of [{ platform: null }, { status: 1 }, { length: 3 }, { format: null }, { edit_rating: "great" }]) {
      expect(() => parsePostFrontmatter(bad, "daily/2099-01-05/linkedin.md")).toThrow(
        /content\/daily\/2099-01-05\/linkedin\.md/,
      );
    }
  });
});
