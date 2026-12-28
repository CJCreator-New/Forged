import { expect, test } from "@playwright/test";
import { STATES } from "../visual/states";
import { openState } from "./lib/load";
import { record } from "./lib/report";
import { ACT_DELAY_MS, API_DELAY_MS, CLS_BUDGET, CLS_LOAD_BUDGET, markShifts, observeShifts, readShifts, slowDown } from "./lib/shifts";

const WIDTHS = [360, 1280] as const;

for (const state of STATES) {
  for (const width of WIDTHS) {
    test(`layout shift ${state.name} ${width}`, async ({ page }) => {
      test.setTimeout(90_000);
      await slowDown(page);
      const opened = await openState(page, state, { width, apiDelay: API_DELAY_MS, actDelay: ACT_DELAY_MS, init: [observeShifts], loaded: markShifts });
      const cold = await readShifts(page);
      await opened.again();
      const cached = await readShifts(page);
      const failures: string[] = [];
      if (cold.load > CLS_LOAD_BUDGET) failures.push(`cold page load CLS ${cold.load.toFixed(4)} exceeds ${CLS_LOAD_BUDGET}`, ...cold.top.map((t) => `cold ${t}`));
      if (cached.load > CLS_LOAD_BUDGET) failures.push(`cached page load CLS ${cached.load.toFixed(4)} exceeds ${CLS_LOAD_BUDGET}`, ...cached.top.map((t) => `cached ${t}`));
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
          "max:cachedLoad": cached.load,
          "max:cachedAct": cached.act,
          "max:inputDriven": Math.max(cold.excluded, cached.excluded),
          shifts: cold.count + cached.count,
          unsettled: opened.unsettled.length,
        },
        failures,
        note: opened.unsettled.length > 0 ? `unsettled ${opened.unsettled.join("; ")}` : undefined,
      });
      expect(shown).toEqual([]);
    });
  }
}
