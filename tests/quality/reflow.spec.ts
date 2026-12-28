import { expect, test } from "@playwright/test";
import { STATES } from "../visual/states";
import { openState, resize } from "./lib/load";
import { STRETCH, TEXT_ZOOM_WIDTHS, ZOOM_VIEWPORTS, chrome, clips, overflow, overflowFailures, stretch, textZoom } from "./lib/reflow";
import { record } from "./lib/report";

for (const state of STATES) {
  test(`reflow ${state.name}`, async ({ page }) => {
    test.setTimeout(90_000);
    await openState(page, state, { width: 1280, height: 1024 });
    const failures: string[] = [];
    const numbers: Record<string, number> = {};

    for (const view of ZOOM_VIEWPORTS) {
      await resize(page, view.width, view.height);
      const o = await overflow(page);
      numbers[`max:excess${view.width}`] = o.excess;
      numbers[`wide${view.width}`] = o.wide.length;
      failures.push(...overflowFailures(`zoom ${view.label} (${view.width}x${view.height})`, o));
      if (view.width === 320) {
        const c = await chrome(page);
        numbers.pinned320 = c.pinned.length;
        numbers.sticky320 = c.sticky;
        if (c.bars.length < 2) failures.push(`zoom 400%: expected the top bar and the tab bar, found ${c.bars.map((b) => b.name).join(", ") || "none"}`);
        for (const bar of c.bars) if (bar.position === "fixed" || bar.position === "sticky") failures.push(`zoom 400%: the ${bar.name} is ${bar.position} in a 256px tall viewport`);
        for (const pin of c.pinned) failures.push(`zoom 400%: ${pin.selector} is ${pin.position} and covers ${pin.height}px of 256px`);
      }
    }

    for (const width of TEXT_ZOOM_WIDTHS) {
      await resize(page, width, 900);
      await textZoom(page, 200);
      const o = await overflow(page);
      const clipped = await clips(page);
      numbers[`max:textExcess${width}`] = o.excess;
      numbers[`clipped${width}`] = clipped.length;
      if (o.excess > 0) failures.push(`text 200% at ${width}: page scrolls sideways by ${o.excess}px`, ...o.culprits.map((c) => `text 200% at ${width}: ${c}`));
      for (const clip of clipped) {
        failures.push(`text 200% at ${width}: ${clip.selector} clips its text by ${clip.by}px on the ${clip.axis} axis${clip.truncation ? " (truncated, full text not exposed by title or name)" : ""}`);
      }
      await textZoom(page, null);
    }

    await resize(page, 360, 900);
    numbers.stretched = await stretch(page, STRETCH);
    const long = await overflow(page);
    numbers["max:longExcess360"] = long.excess;
    if (long.excess > 0) failures.push(`labels +${STRETCH * 100}% at 360: page scrolls sideways by ${long.excess}px`, ...long.culprits.map((c) => `labels +${STRETCH * 100}% at 360: ${c}`));

    const shown = record(test.info(), { check: "reflow", state: state.name, variant: "zoom+text+long", numbers, failures });
    expect(shown).toEqual([]);
  });
}
