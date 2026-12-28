import { expect, test } from "@playwright/test";
import { STATES } from "../visual/states";
import { kindsOf, openState, resize } from "./lib/load";
import { mergeViews, record } from "./lib/report";
import { coverage, inspectState, matrix, stateFailures } from "./lib/states";

const VIEWS = [
  { width: 1280, height: 900 },
  { width: 360, height: 900 },
] as const;

test("state matrix has a fixture for every required kind", () => {
  const cells = coverage(STATES.map((s) => s.name));
  const missing = cells.filter((c) => c.states.length === 0).map((c) => `${c.screen}-${c.kind}`);
  console.log(`[quality:states] matrix\n${matrix(cells)}`);
  const shown = record(test.info(), {
    check: "states-matrix",
    state: "matrix",
    variant: "required",
    numbers: { required: cells.length, present: cells.length - missing.length, missing: missing.length },
    failures: missing.map((name) => `no fixture named ${name} in tests/visual/states`),
    note: missing.length ? `missing=${missing.join(",")}` : "",
  });
  expect(shown).toEqual([]);
});

for (const state of STATES) {
  test(`state ${state.name}`, async ({ page }) => {
    const kinds = kindsOf(state.name);
    const opened = await openState(page, state, VIEWS[0]);
    const found: { view: string; text: string }[] = [];
    const numbers: Record<string, number> = { "max:h1": 0, blank: 0, junk: 0, alerts: 0, status: 0, recovery: 0 };
    const chars: string[] = [];
    for (const view of VIEWS) {
      if (view !== VIEWS[0]) await resize(page, view.width, view.height);
      const snap = await inspectState(page);
      numbers["max:h1"] = Math.max(numbers["max:h1"], snap.h1);
      if (snap.mainChars === 0) numbers.blank++;
      chars.push(`${snap.mainChars}@${view.width}`);
      numbers.junk += snap.junk.length;
      numbers.alerts = Math.max(numbers.alerts, snap.alerts.length);
      numbers.status = Math.max(numbers.status, snap.statuses.length + snap.busy + snap.skeletons);
      numbers.recovery = view === VIEWS[0] ? snap.recovery.length : Math.min(numbers.recovery, snap.recovery.length);
      found.push(...stateFailures(kinds, snap).map((text) => ({ view: `${view.width}`, text })));
    }
    const failures = mergeViews(found);
    const unmocked = opened.unmocked();
    numbers.apiCalls = opened.calls.length;
    numbers.unmocked = unmocked.length;
    for (const key of unmocked) failures.push(`API call ${key} hit the 599 unmocked fallback`);
    const shown = record(test.info(), { check: "states", state: state.name, variant: `kinds=${kinds.join("+") || "none"}`, numbers, failures, note: `chars=${chars.join(",")}` });
    expect(shown).toEqual([]);
  });
}
