import { expect, test } from "@playwright/test";
import { STATES } from "../visual/states";
import { mergeFailures, walkFocus, type FocusMode, type FocusWalk } from "./lib/focus";
import { openState, setTheme } from "./lib/load";
import { record } from "./lib/report";

const WIDTHS = [360, 1280] as const;
const MODES: FocusMode[] = ["light", "dark", "forced"];

for (const state of STATES) {
  for (const width of WIDTHS) {
    test(`focus ${state.name} ${width}`, async ({ page }) => {
      test.setTimeout(120_000);
      await openState(page, state, { width });
      const walks: { mode: FocusMode; walk: FocusWalk }[] = [];
      for (const mode of MODES) {
        await setTheme(page, mode === "dark" ? "dark" : "light", mode === "forced");
        walks.push({ mode, walk: await walkFocus(page, mode) });
      }
      const numbers: Record<string, number> = { stops: 0, failures: 0, browserDrawn: 0 };
      const ratios: number[] = [];
      for (const { mode, walk } of walks) {
        numbers.stops += walk.stops;
        numbers.failures += walk.failures.length;
        numbers.browserDrawn += walk.internal;
        numbers[mode] = walk.stops;
        if (walk.capped) numbers.capped = (numbers.capped ?? 0) + 1;
        if (walk.minRatio !== null) ratios.push(walk.minRatio);
        for (const failure of walk.failures) numbers[failure.kind] = (numbers[failure.kind] ?? 0) + 1;
      }
      const shown = record(test.info(), {
        check: "focus",
        state: state.name,
        variant: `${width}`,
        numbers,
        failures: mergeFailures(walks).map((f) => f.text),
        note: `lowestRatio=${ratios.length ? Math.min(...ratios).toFixed(2) : "n/a"}`,
      });
      expect(shown).toEqual([]);
    });
  }
}
