import fs from "node:fs";
import { describe, expect, it, vi } from "vitest";

// The switch is forced on here so config/features.json stays untouched.
vi.mock("../features/flags", () => ({
  carouselRender: () => true,
  logo: () => ({ enabled: false, corner: "top-right", size: "small", opacity: 1, all_slides: false }),
}));

import { renderDeck } from "./render";
import { sampleDeck } from "./fixtures";
import { resolveContentPath } from "../store/paths";

// Real Chromium run. Skipped unless POSTLINE_RENDER_TEST=1.
describe.skipIf(process.env.POSTLINE_RENDER_TEST !== "1")("real render", () => {
  it("renders a 7 slide deck to PNGs and a PDF", async () => {
    const r = await renderDeck({ date: "2099-12-31", deck: sampleDeck("linkedin", "clean-light") });
    expect(r.skipped).toBe(false);
    if (r.skipped) return;
    for (const f of r.files) {
      const size = fs.statSync(resolveContentPath(f)).size;
      console.log(f, size);
      expect(size).toBeGreaterThan(0);
    }
  }, 120000);
});
