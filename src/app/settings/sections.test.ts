import { describe, expect, it } from "vitest";
import { SECTIONS, TRACKED_IDS, activeSection, sectionFromHash } from "./sections";

const tops = (...values: number[]) => values.map((top, i) => ({ id: `s${i}`, top }));

describe("activeSection", () => {
  it("picks the last section that has passed the reading line", () => {
    expect(activeSection(tops(-400, 80, 600), 120, false)).toBe("s1");
    expect(activeSection(tops(-900, -300, 120), 120, false)).toBe("s2");
  });

  it("starts on the first section before anything has scrolled past", () => {
    expect(activeSection(tops(300, 900, 1500), 120, false)).toBe("s0");
  });

  it("picks the last section at the end of the page, even if it never reached the line", () => {
    expect(activeSection(tops(-900, 200, 500), 120, true)).toBe("s2");
  });

  it("has no answer without sections", () => {
    expect(activeSection([], 120, false)).toBeNull();
  });
});

describe("section list", () => {
  it("has unique ids and tracks every section except the Features parent", () => {
    const ids = SECTIONS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(TRACKED_IDS).toEqual(["drafting", "carousel", "performance", "keys", "models", "usage"]);
  });
});

describe("sectionFromHash", () => {
  it("accepts the hash of any listed section, with or without the leading #", () => {
    expect(sectionFromHash("#models")).toBe("models");
    expect(sectionFromHash("features")).toBe("features");
  });

  it("ignores an empty or unknown hash", () => {
    expect(sectionFromHash("")).toBeNull();
    expect(sectionFromHash("#")).toBeNull();
    expect(sectionFromHash("#logo-opacity")).toBeNull();
  });
});
