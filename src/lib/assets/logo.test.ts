import { describe, expect, it } from "vitest";
import { LOGO_ASSET_PATHS, logoOpacity, logoSlots, placeLogo, validateLogoFile } from "./logo";

const MB = 1024 * 1024;

function png(width: number, length = 32): Uint8Array {
  const b = new Uint8Array(length);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (length >= 20) {
    b[16] = (width >>> 24) & 255;
    b[17] = (width >>> 16) & 255;
    b[18] = (width >>> 8) & 255;
    b[19] = width & 255;
  }
  return b;
}

const enc = (s: string) => new TextEncoder().encode(s);
const TYPE_MSG = "Only PNG or SVG logos are allowed.";

describe("validateLogoFile", () => {
  it("accepts a PNG at width 400", () => {
    expect(validateLogoFile({ name: "logo.png", sizeBytes: 1000, head: png(400) })).toEqual({
      ok: true,
      kind: "png",
    });
  });
  it("rejects a PNG at width 399", () => {
    expect(validateLogoFile({ name: "logo.png", sizeBytes: 1000, head: png(399) })).toEqual({
      ok: false,
      message: "PNG logos must be at least 400 pixels wide.",
    });
  });
  it("rejects a PNG with a short head", () => {
    expect(validateLogoFile({ name: "logo.png", sizeBytes: 1000, head: png(500, 20) })).toEqual({
      ok: false,
      message: "Could not read the PNG size.",
    });
  });
  it("accepts an SVG with BOM and whitespace", () => {
    const head = enc("﻿  \n\t<SVG xmlns='http://www.w3.org/2000/svg'></svg>");
    expect(validateLogoFile({ name: "Logo.SVG", sizeBytes: 500, head })).toEqual({
      ok: true,
      kind: "svg",
    });
  });
  it("rejects a JPG", () => {
    const head = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
    expect(validateLogoFile({ name: "logo.jpg", sizeBytes: 500, head })).toEqual({
      ok: false,
      message: TYPE_MSG,
    });
  });
  it("rejects a JPG renamed to .png", () => {
    const head = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
    expect(validateLogoFile({ name: "logo.png", sizeBytes: 500, head })).toEqual({
      ok: false,
      message: TYPE_MSG,
    });
  });
  it("rejects a 3 MB file even with a valid head", () => {
    expect(validateLogoFile({ name: "logo.png", sizeBytes: 3 * MB, head: png(800) })).toEqual({
      ok: false,
      message: "Logo files must be 2 MB or smaller.",
    });
  });
  it("accepts an exactly 2 MB file", () => {
    expect(validateLogoFile({ name: "logo.png", sizeBytes: 2 * MB, head: png(800) }).ok).toBe(true);
  });
  it("detects malicious content placed late in a large SVG", () => {
    const padding = " ".repeat(4096);
    const payloads = [
      `<svg xmlns="http://www.w3.org/2000/svg">${padding}<script>alert(1)</script></svg>`,
      `<svg xmlns="http://www.w3.org/2000/svg">${padding}<rect onload="alert(1)" /></svg>`,
      `<svg xmlns="http://www.w3.org/2000/svg">${padding}<foreignObject><div>x</div></foreignObject></svg>`,
      `<svg xmlns="http://www.w3.org/2000/svg">${padding}<a href="javascript:alert(1)">x</a></svg>`,
    ];
    for (const svg of payloads) {
      const bytes = enc(svg);
      expect(validateLogoFile({ name: "logo.svg", sizeBytes: bytes.length, head: bytes })).toEqual({
        ok: false,
        message: "SVG logos must not contain scripts, event handlers, or external references.",
      });
    }
  });
  it("accepts a clean large SVG", () => {
    const clean = enc(`<svg xmlns="http://www.w3.org/2000/svg">${"<!-- ok -->".repeat(500)}<circle r="10"/></svg>`);
    expect(validateLogoFile({ name: "logo.svg", sizeBytes: clean.length, head: clean })).toEqual({
      ok: true,
      kind: "svg",
    });
  });
});

describe("placeLogo", () => {
  const base = { slideW: 1080, slideH: 1350, logoAspect: 2 };
  const cases: Array<[string, string, number, number, number, number]> = [
    ["top-left", "small", 60, 60, 108, 54],
    ["top-left", "medium", 60, 60, 162, 81],
    ["top-left", "large", 60, 60, 216, 108],
    ["top-right", "small", 912, 60, 108, 54],
    ["top-right", "medium", 858, 60, 162, 81],
    ["top-right", "large", 804, 60, 216, 108],
    ["bottom-left", "small", 60, 1236, 108, 54],
    ["bottom-left", "medium", 60, 1209, 162, 81],
    ["bottom-left", "large", 60, 1182, 216, 108],
    ["bottom-right", "small", 912, 1236, 108, 54],
    ["bottom-right", "medium", 858, 1209, 162, 81],
    ["bottom-right", "large", 804, 1182, 216, 108],
  ];
  it.each(cases)("%s %s", (corner, size, x, y, width, height) => {
    expect(
      placeLogo({ ...base, corner: corner as never, size: size as never }),
    ).toEqual({ x, y, width, height });
  });
  it("throws on a bad aspect", () => {
    for (const logoAspect of [0, -1, NaN, Infinity]) {
      expect(() =>
        placeLogo({ ...base, corner: "top-left", size: "small", logoAspect }),
      ).toThrow(Error);
    }
  });
});

describe("logoOpacity", () => {
  it("clamps and defaults", () => {
    expect(logoOpacity(undefined)).toBe(1);
    expect(logoOpacity(NaN)).toBe(1);
    expect(logoOpacity(0.2)).toBe(0.6);
    expect(logoOpacity(0.8)).toBe(0.8);
    expect(logoOpacity(5)).toBe(1);
  });
});

describe("logoSlots", () => {
  const types = ["cover", "body", "body", "body", "cta"];
  it("cover and cta only", () => {
    expect(logoSlots({ slideCount: 5, types, allSlides: false })).toEqual([0, 4]);
  });
  it("every slide when allSlides", () => {
    expect(logoSlots({ slideCount: 5, types, allSlides: true })).toEqual([0, 1, 2, 3, 4]);
  });
});

describe("LOGO_ASSET_PATHS", () => {
  it("lists both files", () => {
    expect([...LOGO_ASSET_PATHS]).toEqual(["assets/logo.png", "assets/logo.svg"]);
  });
});
