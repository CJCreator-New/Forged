import path from "node:path";
import { expect, test } from "@playwright/test";
import { STATES } from "../visual/states";
import { hierarchyFailures, measureHierarchy, squint } from "./lib/hierarchy";
import { openState, resize } from "./lib/load";
import { mergeViews, record } from "./lib/report";

const VIEWS = [
  { width: 1280, height: 900 },
  { width: 360, height: 900 },
] as const;

for (const state of STATES) {
  test(`hierarchy ${state.name}`, async ({ page }) => {
    await openState(page, state, VIEWS[0]);
    const found: { view: string; text: string }[] = [];
    const numbers: Record<string, number> = {};
    for (const view of VIEWS) {
      if (view !== VIEWS[0]) await resize(page, view.width, view.height);
      const h = await measureHierarchy(page);
      numbers[`max:primary${view.width}`] = h.primaries.filter((p) => p.inView).length;
      numbers[`max:primaryPage${view.width}`] = h.primaries.length;
      numbers[`max:h1px${view.width}`] = h.h1Size;
      numbers[`max:maxOtherPx${view.width}`] = h.largest?.size ?? 0;
      numbers[`headings${view.width}`] = h.headings.length;
      found.push(...hierarchyFailures(h).map((text) => ({ view: `${view.width}`, text })));
      await squint(page, path.join(test.info().project.outputDir, "squint", `${state.name}-${view.width}.png`));
    }
    const shown = record(test.info(), { check: "hierarchy", state: state.name, variant: "1280+360", numbers, failures: mergeViews(found) });
    expect(shown).toEqual([]);
  });
}
