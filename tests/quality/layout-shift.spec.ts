import { expect, test } from "@playwright/test";
import { STATES } from "../visual/states";
import { openState, settle } from "./lib/load";
import { record } from "./lib/report";
import { API_DELAY_MS, CLS_BUDGET, markShifts, observeShifts, readShifts, slowDown } from "./lib/shifts";

const WIDTHS = [360, 1280] as const;

for (const state of STATES) {
  for (const width of WIDTHS) {
    test(`layout shift ${state.name} ${width}`, async ({ page }) => {
      test.setTimeout(90_000);
      await slowDown(page);
      await openState(page, state, { width, apiDelay: API_DELAY_MS, init: [observeShifts], loaded: markShifts });
      const cold = await readShifts(page);
      await page.reload();
      await settle(page, state, markShifts);
      const cached = await readShifts(page);
      const failures: string[] = [];
      if (cold.total > CLS_BUDGET) failures.push(`cold load CLS ${cold.total.toFixed(4)} exceeds ${CLS_BUDGET}`, ...cold.top.map((t) => `cold ${t}`));
      if (cached.total > CLS_BUDGET) failures.push(`cached load CLS ${cached.total.toFixed(4)} exceeds ${CLS_BUDGET}`, ...cached.top.map((t) => `cached ${t}`));
      const shown = record(test.info(), {
        check: "layout-shift",
        state: state.name,
        variant: `${width}`,
        numbers: {
          "max:cold": cold.total,
          "max:coldLoad": cold.load,
          "max:coldAct": cold.act,
          "max:cached": cached.total,
          "max:inputDriven": Math.max(cold.excluded, cached.excluded),
          shifts: cold.count + cached.count,
        },
        failures,
      });
      expect(shown).toEqual([]);
    });
  }
}
