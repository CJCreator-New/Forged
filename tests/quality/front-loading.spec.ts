import { expect, test } from "@playwright/test";
import { STATES } from "../visual/states";
import { auditNames, parseAria } from "./lib/aria";
import { alertFailures, inspectFront, truncationFailures } from "./lib/front";
import { openState, resize } from "./lib/load";
import { mergeViews, record } from "./lib/report";

const VIEWS = [
  { width: 1280, height: 900 },
  { width: 360, height: 900 },
] as const;

for (const state of STATES) {
  test(`front-loading ${state.name}`, async ({ page }) => {
    await openState(page, state, VIEWS[0]);
    const failures: { view: string; text: string }[] = [];
    const numbers: Record<string, number> = { controls: 0, unnamed: 0, filler: 0, duplicates: 0, alerts: 0, truncated: 0 };
    for (const view of VIEWS) {
      if (view !== VIEWS[0]) await resize(page, view.width, view.height);
      const audit = auditNames(parseAria(await page.getByRole("main").ariaSnapshot()));
      const dom = await inspectFront(page);
      const found: string[] = [];
      if (audit.firstHeadingLevel !== 1) found.push(`first heading in <main> is level ${audit.firstHeadingLevel || "none"} ("${audit.firstHeading}"), not the h1`);
      found.push(...audit.unnamed, ...audit.filler, ...audit.duplicates, ...alertFailures(dom.alerts));
      if (view.width === 360) found.push(...truncationFailures(dom.truncated));
      numbers.controls += audit.controls;
      numbers.unnamed += audit.unnamed.length;
      numbers.filler += audit.filler.length;
      numbers.duplicates += audit.duplicates.length;
      numbers.alerts += dom.alerts.length;
      if (view.width === 360) numbers.truncated = dom.truncated.length;
      failures.push(...found.map((text) => ({ view: `${view.width}`, text })));
    }
    const shown = record(test.info(), { check: "front-loading", state: state.name, variant: "1280+360", numbers, failures: mergeViews(failures) });
    expect(shown).toEqual([]);
  });
}
