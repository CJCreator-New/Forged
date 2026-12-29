import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import features from "../../../config/features.json";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { FEATURE_DEFAULTS } from "./defaults";
import * as flags from "./flags";
import { listSwitches } from "./switches";

function useTrackedDefaultsOnly(): void {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "postline-flags-defaults-"));
  fs.mkdirSync(path.join(dir, "config"));
  fs.writeFileSync(path.join(dir, "config", "features.json"), JSON.stringify(features), "utf8");
  vi.spyOn(process, "cwd").mockReturnValue(dir);
  onTestFinished(() => fs.rmSync(dir, { recursive: true, force: true }));
}

describe("feature switches (defaults load)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("config/features.json matches the documented defaults", () => {
    expect(features).toEqual(FEATURE_DEFAULTS);
  });

  it("each switch function returns its default", () => {
    useTrackedDefaultsOnly();
    expect(flags.trendMode()).toBe(false);
    expect(flags.humanise()).toBe(true);
    expect(flags.carouselRender()).toBe(false);
    expect(flags.icons()).toBe(false);
    expect(flags.theme()).toBe("clean-light");
    expect(flags.styling()).toEqual({ corner: "rounded", card: "flat", padding: "medium" });
    expect(flags.logo().enabled).toBe(false);
    expect(flags.variants()).toBe(2);
    expect(flags.length()).toBe("medium");
    expect(flags.performanceLoop()).toEqual({ enabled: true, min_posts: 20, min_group: 3 });
    expect(flags.linterSoftWarnings()).toBe(true);
  });

  it("the settings list shows a default and a current value for every switch", () => {
    useTrackedDefaultsOnly();
    const rows = listSwitches();
    expect(rows).toHaveLength(Object.keys(FEATURE_DEFAULTS).length);
    for (const row of rows) {
      expect(row.currentValue).toEqual(row.defaultValue);
    }
  });

  it("reads updated config/features.json dynamically on each call", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "postline-flags-"));
    try {
      const cfgDir = path.join(tmp, "config");
      const cfgFile = path.join(cfgDir, "features.json");
      fs.mkdirSync(cfgDir);
      fs.writeFileSync(cfgFile, JSON.stringify(FEATURE_DEFAULTS, null, 2), "utf8");
      vi.spyOn(process, "cwd").mockReturnValue(tmp);

      expect(flags.trendMode()).toBe(false);
      expect(flags.variants()).toBe(2);

      fs.writeFileSync(
        cfgFile,
        JSON.stringify({
          ...FEATURE_DEFAULTS,
          trend_mode: true,
          variants: 3,
          logo: { ...FEATURE_DEFAULTS.logo, enabled: true, corner: "bottom-left", opacity: 0.75 },
        }),
        "utf8",
      );

      expect(flags.trendMode()).toBe(true);
      expect(flags.variants()).toBe(3);
      expect(flags.logo()).toEqual({
        enabled: true,
        corner: "bottom-left",
        size: "small",
        opacity: 0.75,
        all_slides: false,
      });
      const rows = listSwitches();
      expect(rows.find((r) => r.key === "trend_mode")?.currentValue).toBe(true);
      expect(rows.find((r) => r.key === "variants")?.currentValue).toBe(3);
    } finally {
      vi.restoreAllMocks();
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("overlays config/features.local.json on top of defaults and throws on invalid local JSON", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "postline-flags-local-"));
    try {
      const cfgDir = path.join(tmp, "config");
      const defaultsFile = path.join(cfgDir, "features.json");
      const localFile = path.join(cfgDir, "features.local.json");
      fs.mkdirSync(cfgDir);
      fs.writeFileSync(defaultsFile, JSON.stringify({ ...FEATURE_DEFAULTS, variants: 2 }, null, 2), "utf8");
      fs.writeFileSync(
        localFile,
        JSON.stringify({ trend_mode: true, styling: { corner: "square" } }),
        "utf8",
      );
      vi.spyOn(process, "cwd").mockReturnValue(tmp);

      expect(flags.trendMode()).toBe(true);
      expect(flags.variants()).toBe(2);
      expect(flags.styling()).toEqual({ corner: "square", card: "flat", padding: "medium" });

      fs.writeFileSync(localFile, "{bad-json", "utf8");
      expect(() => flags.trendMode()).toThrow(/Invalid config\/features\.local\.json/);
    } finally {
      vi.restoreAllMocks();
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
