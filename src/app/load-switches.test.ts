import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { dailyFeatures } from "./daily/features";
import { loadSwitches } from "./load-switches";

vi.mock("next/server", () => ({ connection: async () => {} }));

const rows = (over: Record<string, unknown> = {}) =>
  Object.entries({ trend_mode: false, humanise: true, length: "medium", ...over }).map(([key, currentValue]) => ({
    key,
    defaultValue: currentValue,
    currentValue,
  }));

describe("loadSwitches (ADR 0010)", () => {
  it("returns the switch rows the API would return", async () => {
    expect(await loadSwitches(() => rows())).toEqual(rows());
  });

  it("returns null when the config cannot be read, so the screen shows its load error", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    expect(
      await loadSwitches(() => {
        throw new Error("EACCES");
      }),
    ).toBeNull();
    expect(log.mock.calls[0][0]).toContain("page.features_failed");
    log.mockRestore();
  });

  it("reads the real config by default", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "postline-switches-"));
    fs.mkdirSync(path.join(dir, "config"));
    fs.copyFileSync(path.resolve("config/features.json"), path.join(dir, "config", "features.json"));
    const cwd = vi.spyOn(process, "cwd").mockReturnValue(dir);
    try {
      const real = await loadSwitches();
      expect(real?.map((r) => r.key)).toContain("trend_mode");
    } finally {
      cwd.mockRestore();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("dailyFeatures", () => {
  it("takes trend mode, humanise and length from the rows", () => {
    expect(dailyFeatures(rows({ length: "long", trend_mode: true, humanise: false }))).toEqual({
      trendMode: true,
      humanise: false,
      length: "long",
    });
  });

  it("falls back to medium for an unknown length and off for a non-boolean switch", () => {
    expect(dailyFeatures(rows({ length: "huge", trend_mode: "yes" }))).toEqual({ trendMode: false, humanise: true, length: "medium" });
  });

  it("leaves the switches unset when the rows could not load", () => {
    expect(dailyFeatures(null)).toEqual({ trendMode: null, humanise: null, length: "medium" });
  });
});
