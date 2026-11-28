import { describe, expect, it } from "vitest";
import { getIconSvg, isKnownIcon, listIconNames, searchIcons } from "./index";

describe("icon index", () => {
  const names = listIconNames();

  it("lists sorted kebab-case names including known icons", () => {
    expect(names).toEqual([...names].sort());
    expect(names).toContain("cpu");
    expect(names).toContain("users");
    expect(names).toContain("bar-chart");
    expect(names).toContain("message-circle");
    expect(names.every((n) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(n))).toBe(true);
  });

  it("ranks prefix matches before contains matches", () => {
    const res = searchIcons("us", 200);
    const firstNonPrefix = res.findIndex((n) => !n.startsWith("us"));
    expect(res.length).toBeGreaterThan(0);
    expect(res[0].startsWith("us")).toBe(true);
    if (firstNonPrefix !== -1) {
      expect(res.slice(firstNonPrefix).every((n) => !n.startsWith("us"))).toBe(true);
      expect(res.slice(firstNonPrefix).every((n) => n.includes("us"))).toBe(true);
    }
  });

  it("is case-insensitive", () => {
    expect(searchIcons("CPU")).toContain("cpu");
  });

  it("empty query respects the limit", () => {
    expect(searchIcons("", 5)).toEqual(names.slice(0, 5));
    expect(searchIcons("").length).toBe(40);
  });

  it("caps limit at 200", () => {
    expect(searchIcons("", 5000).length).toBe(200);
  });

  it("returns svg using currentColor", () => {
    const svg = getIconSvg("cpu");
    expect(svg).not.toBeNull();
    expect(svg).toContain("<svg");
    expect(svg).toContain("currentColor");
  });

  it("returns null for unknown or unsafe names", () => {
    for (const bad of ["../package.json", "a/b", "", "missing-icon", "cpu.svg", "..\\x"]) {
      expect(getIconSvg(bad)).toBeNull();
    }
  });

  it("isKnownIcon mirrors the index", () => {
    expect(isKnownIcon("cpu")).toBe(true);
    expect(isKnownIcon("missing-icon")).toBe(false);
    expect(isKnownIcon("../x")).toBe(false);
    expect(names.every((n) => isKnownIcon(n))).toBe(true);
  });
});
