import { expect, test, type Page } from "@playwright/test";
import type { State } from "../visual/states";
import { hold } from "../visual/states/types";
import { auditNames, parseAria } from "./lib/aria";
import { walkFocus } from "./lib/focus";
import { alertFailures, inspectFront, truncationFailures } from "./lib/front";
import { hierarchyFailures, measureHierarchy } from "./lib/hierarchy";
import { openState, resize } from "./lib/load";
import { chrome, clips, overflow, overflowFailures, stretch, textZoom } from "./lib/reflow";
import { record } from "./lib/report";
import { CLS_BUDGET, observeShifts, readShifts } from "./lib/shifts";
import { coverage, covers, inspectState, stateFailures } from "./lib/states";

const BASE: State = { name: "selftest", path: "/" };

async function inject(page: Page, html: string, where: "append" | "prepend" = "append"): Promise<void> {
  await page.evaluate(
    ([markup, place]) => {
      const box = document.createElement("div");
      box.setAttribute("data-selftest", "");
      box.innerHTML = markup;
      const main = document.querySelector("main");
      if (place === "prepend") main?.prepend(box);
      else main?.append(box);
    },
    [html, where] as const,
  );
}

async function style(page: Page, css: string): Promise<void> {
  await page.evaluate((text) => {
    const tag = document.createElement("style");
    tag.setAttribute("data-selftest", "");
    tag.textContent = text;
    document.head.append(tag);
  }, css);
}

async function clear(page: Page): Promise<void> {
  await page.evaluate(() => document.querySelectorAll("[data-selftest]").forEach((el) => el.remove()));
}

function fired(name: string, numbers: Record<string, number>): void {
  record(test.info(), { check: "selftest", state: name, variant: "detector", numbers, failures: [] });
}

test.describe("selftest: layout shift", () => {
  test("a late banner above the content is measured and attributed", async ({ page }) => {
    await openState(page, BASE, { width: 1280, init: [observeShifts] });
    const before = await readShifts(page, 100);
    await page.evaluate(() => {
      setTimeout(() => {
        const banner = document.createElement("div");
        banner.setAttribute("data-selftest", "");
        banner.style.height = "240px";
        banner.textContent = "Late banner";
        document.querySelector("main")?.prepend(banner);
      }, 700);
    });
    const after = await readShifts(page, 1200);
    fired("late-banner", { "max:before": before.total, "max:after": after.total, shifts: after.count });
    expect(after.total - before.total).toBeGreaterThan(CLS_BUDGET);
    expect(after.top[0]).toMatch(/moved 0,240px/);
  });

  test("a shift right after a key press is excluded as input driven", async ({ page }) => {
    await openState(page, BASE, { width: 1280, init: [observeShifts] });
    const before = await readShifts(page, 100);
    await page.evaluate(() => {
      window.addEventListener("keydown", () => {
        const banner = document.createElement("div");
        banner.style.height = "240px";
        document.querySelector("main")?.prepend(banner);
      });
    });
    await page.keyboard.press("Shift");
    const after = await readShifts(page, 300);
    fired("input-driven", { "max:counted": after.total - before.total, "max:excluded": after.excluded });
    expect(after.total - before.total).toBeLessThanOrEqual(CLS_BUDGET);
    expect(after.excluded).toBeGreaterThan(CLS_BUDGET);
  });
});

test.describe("selftest: focus", () => {
  test("removed outlines are reported at every stop", async ({ page }) => {
    await openState(page, BASE, { width: 1280 });
    await style(page, "*:focus-visible, *:has(:focus-visible) { outline: none !important; }");
    const walk = await walkFocus(page, "light");
    const missing = walk.failures.filter((f) => f.kind === "no-indicator").length;
    fired("outline-removed", { stops: walk.stops, missing });
    expect(walk.stops).toBeGreaterThan(5);
    expect(missing).toBe(walk.stops);
  });

  test("a thin outline is not accepted as an indicator", async ({ page }) => {
    await openState(page, BASE, { width: 1280 });
    await style(page, "*:focus-visible, *:has(:focus-visible) { outline-width: 1px !important; }");
    const walk = await walkFocus(page, "light", 12);
    const thin = walk.failures.filter((f) => f.kind === "no-indicator" && f.detail.includes("1px")).length;
    fired("outline-thin", { stops: walk.stops, thin });
    expect(thin).toBe(walk.stops);
  });

  test("a ring the colour of the page fails contrast, and forced colours skip the ratio", async ({ page }) => {
    await openState(page, BASE, { width: 1280 });
    await style(page, "*:focus-visible, *:has(:focus-visible) { outline-color: var(--color-background) !important; }");
    const light = await walkFocus(page, "light", 12);
    const low = light.failures.filter((f) => f.kind === "low-contrast").length;
    const forced = await walkFocus(page, "forced", 12);
    fired("ring-contrast", { stops: light.stops, low, lowestRatio: light.minRatio ?? 0, forcedLow: forced.failures.filter((f) => f.kind === "low-contrast").length });
    expect(low).toBeGreaterThan(0);
    expect(light.minRatio).toBeLessThan(3);
    expect(forced.failures.filter((f) => f.kind === "low-contrast")).toEqual([]);
  });

  test("a fixed bar over the content is reported as obscuring focus", async ({ page }) => {
    await openState(page, BASE, { width: 1280 });
    await page.evaluate(() => {
      const bar = document.createElement("div");
      bar.setAttribute("data-selftest", "");
      bar.id = "selftest-cover";
      bar.style.cssText = "position:fixed;inset:0;z-index:2147483647;background:rgb(255 255 255 / 0.5)";
      document.body.append(bar);
    });
    const walk = await walkFocus(page, "light", 12);
    const obscured = walk.failures.filter((f) => f.kind === "obscured");
    fired("fixed-cover", { stops: walk.stops, obscured: obscured.length });
    expect(obscured.length).toBe(walk.stops);
    expect(obscured[0].detail).toContain("div#selftest-cover (fixed)");
  });

  test("a control parked outside the viewport is reported as off screen", async ({ page }) => {
    await openState(page, BASE, { width: 1280 });
    await inject(page, '<button type="button" style="position:fixed;top:-400px;left:0">Parked</button>', "prepend");
    const walk = await walkFocus(page, "light");
    const off = walk.failures.filter((f) => f.kind === "offscreen");
    fired("offscreen", { stops: walk.stops, offscreen: off.length });
    expect(off.map((f) => f.where).join(" ")).toContain("Parked");
  });

  test("a missing skip link and focus dropping to body are reported", async ({ page }) => {
    await openState(page, BASE, { width: 1280 });
    const clean = await walkFocus(page, "light");
    await page.evaluate(() => {
      document.querySelector('a[href^="#"]')?.remove();
      const trap = document.createElement("button");
      trap.type = "button";
      trap.textContent = "Drops focus";
      trap.setAttribute("data-selftest", "");
      trap.addEventListener("focus", () => trap.blur());
      document.querySelector("main")?.prepend(trap);
    });
    const walk = await walkFocus(page, "light");
    const kinds = walk.failures.map((f) => f.kind);
    fired("skip-link-and-focus-loss", { cleanStops: clean.stops, stops: walk.stops, noSkip: kinds.filter((k) => k === "no-skip-link").length, lost: kinds.filter((k) => k === "focus-lost").length });
    expect(clean.failures.filter((f) => f.kind === "no-skip-link" || f.kind === "focus-lost")).toEqual([]);
    expect(clean.capped).toBe(false);
    expect(kinds).toContain("no-skip-link");
    expect(kinds).toContain("focus-lost");
  });

  test("a hidden input passes only when its label carries the ring", async ({ page }) => {
    await openState(page, BASE, { width: 1280 });
    const hidden = "position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)";
    await inject(
      page,
      `<label id="selftest-good"><input type="checkbox" style="${hidden}" />Ring on label</label><label id="selftest-bad"><input type="checkbox" style="${hidden}" />No ring</label>`,
      "prepend",
    );
    await style(page, "#selftest-good:has(:focus-visible) { outline: 2px solid var(--color-focus-ring); outline-offset: 2px; }");
    const walk = await walkFocus(page, "light");
    const text = walk.failures.filter((f) => f.kind === "no-indicator").map((f) => f.where).join(" | ");
    fired("label-ring", { stops: walk.stops, missing: walk.failures.filter((f) => f.kind === "no-indicator").length });
    expect(text).toContain("selftest-bad");
    expect(text).not.toContain("selftest-good");
  });
});

test.describe("selftest: reflow", () => {
  test("a 2000px element is caught, an intentional scroll region is not", async ({ page }) => {
    await openState(page, BASE, { width: 1280, height: 1024 });
    await resize(page, 640, 512);
    const before = await overflow(page);
    await inject(page, '<div role="region" aria-label="Wide table" tabindex="0" style="overflow-x:auto"><div style="width:2000px">Scrollable on purpose</div></div>');
    const region = await overflow(page);
    await inject(page, '<div id="selftest-wide" style="width:2000px">Fixed width</div>');
    const after = await overflow(page);
    fired("wide-element", { "max:before": before.excess, "max:region": region.excess, "max:after": after.excess, wide: after.wide.length });
    expect(region.excess).toBe(before.excess);
    expect(region.wide).toEqual(before.wide);
    expect(after.excess).toBeGreaterThan(1000);
    expect(after.wide.map((w) => w.selector).join(" ")).toContain("selftest-wide");
    expect(overflowFailures("selftest", after).join(" ")).toContain("selftest-wide");
  });

  test("an unlabelled scroll container does not excuse wide content", async ({ page }) => {
    await openState(page, BASE, { width: 1280, height: 1024 });
    await resize(page, 320, 256);
    await inject(page, '<div style="overflow-x:auto"><table id="selftest-table" style="width:900px"><tbody><tr><td>Cell</td></tr></tbody></table></div>');
    const o = await overflow(page);
    fired("bare-scroller", { wide: o.wide.length });
    expect(o.wide.map((w) => w.selector).join(" ")).toContain("selftest-table");
  });

  test("bars that stay fixed in a short viewport are caught", async ({ page }) => {
    await openState(page, BASE, { width: 1280, height: 1024 });
    await resize(page, 360, 900);
    const phone = await chrome(page);
    await resize(page, 320, 256);
    const short = await chrome(page);
    await style(page, 'nav[aria-label="Main navigation"] { position: fixed !important; inset: auto 0 0 0; }');
    const forced = await chrome(page);
    fired("fixed-bars", { phonePinned: phone.pinned.length, shortPinned: short.pinned.length, forcedPinned: forced.pinned.length });
    expect(phone.bars.map((b) => b.position)).toEqual(["fixed", "fixed"]);
    expect(phone.pinned.length).toBeGreaterThanOrEqual(2);
    expect(short.bars.map((b) => b.name).sort()).toEqual(["tab bar", "top bar"]);
    expect(forced.bars.find((b) => b.name === "tab bar")?.position).toBe("fixed");
    expect(forced.pinned.length).toBe(short.pinned.length + 1);
  });

  test("text clipped by a fixed height is caught at 200% text size", async ({ page }) => {
    await openState(page, BASE, { width: 1280, height: 1024 });
    await resize(page, 360, 900);
    await inject(
      page,
      [
        '<p id="selftest-clip" style="height:1.5rem;line-height:1.5rem;overflow:hidden;font-size:1rem;width:10rem">Three short words that wrap onto more lines when text grows</p>',
        '<p id="selftest-titled" title="A truncated line that keeps its full text in a title" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;width:6rem">A truncated line that keeps its full text in a title</p>',
        '<p id="selftest-untitled" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;width:6rem">A truncated line with no way to read the rest</p>',
        '<p id="selftest-fits" style="overflow:hidden">Short</p>',
      ].join(""),
    );
    await textZoom(page, 200);
    const found = (await clips(page)).filter((c) => c.selector.includes("selftest-"));
    await textZoom(page, null);
    fired("clipped-text", { clipped: found.length });
    const names = found.map((c) => c.selector).join(" ");
    expect(names).toContain("selftest-clip");
    expect(names).toContain("selftest-untitled");
    expect(names).not.toContain("selftest-titled");
    expect(names).not.toContain("selftest-fits");
    expect(found.find((c) => c.selector.includes("selftest-clip"))?.axis).toBe("block");
  });

  test("labels that fit only at their English length overflow once stretched", async ({ page }) => {
    await openState(page, BASE, { width: 1280, height: 1024 });
    await resize(page, 360, 900);
    await inject(page, '<button type="button" id="selftest-long" style="white-space:nowrap;font:16px monospace;padding:0">Regenerate every draft at once</button>');
    const before = await overflow(page);
    const count = await stretch(page);
    const after = await overflow(page);
    const text = await page.locator("#selftest-long").innerText();
    fired("long-strings", { "max:before": before.excess, "max:after": after.excess, stretched: count, chars: text.length });
    expect(text.replace(/\s/g, "").length).toBeGreaterThanOrEqual(Math.ceil(26 * 1.4));
    expect(after.excess).toBeGreaterThan(before.excess);
    expect(after.culprits.join(" ")).toContain("selftest-long");
  });
});

test.describe("selftest: states", () => {
  test("the matrix reports missing kinds and matches by prefix or suffix", () => {
    const cells = coverage(["home-filled", "daily-drafts-error", "week-empty-archive"], { home: ["filled", "loading"], daily: ["error", "drafts"], week: ["empty", "error"] });
    const missing = cells.filter((c) => c.states.length === 0).map((c) => `${c.screen}-${c.kind}`);
    fired("matrix", { required: cells.length, missing: missing.length });
    expect(missing).toEqual(["home-loading", "week-error"]);
    expect(covers("daily-error", "daily", "error")).toBe(true);
    expect(covers("daily-errors", "daily", "error")).toBe(false);
    expect(covers("weekly-error", "week", "error")).toBe(false);
  });

  test("leaked values, a second h1 and a blank main are caught", async ({ page }) => {
    await openState(page, BASE, { width: 1280 });
    const clean = await inspectState(page);
    await inject(page, '<p>Reach undefined</p><p>Average NaN</p><p>[object Object]</p><p>Topic: null</p><p>nullable and Nancy are fine</p><p>unmocked GET /api/x</p><input aria-label="Count" value="undefined" /><h1>Second title</h1>');
    const dirty = await inspectState(page);
    await page.evaluate(() => document.querySelector("main")?.replaceChildren());
    const blank = await inspectState(page);
    const tokens = dirty.junk.map((j) => j.token).sort();
    fired("leaked-values", { cleanJunk: clean.junk.length, junk: dirty.junk.length, h1: dirty.h1, blankChars: blank.mainChars });
    expect(clean.junk).toEqual([]);
    expect(tokens).toEqual(["NaN", "[object Object]", "null", "undefined", "undefined", "unmocked"]);
    expect(dirty.h1).toBe(clean.h1 + 1);
    expect(stateFailures([], { ...dirty, h1: 2 }).join(" | ")).toContain("expected exactly one h1, found 2");
    expect(stateFailures([], blank).join(" | ")).toContain("<main> shows no text");
  });

  test("a call that falls through to the 599 fallback is caught", async ({ page }) => {
    const opened = await openState(page, BASE, { width: 1280 });
    const before = opened.unmocked();
    const status = await page.evaluate(async () => (await fetch("/api/quality-selftest")).status);
    fired("unmocked", { before: before.length, after: opened.unmocked().length, status });
    expect(before).toEqual([]);
    expect(status).toBe(599);
    expect(opened.unmocked()).toEqual(["GET /api/quality-selftest"]);
  });

  test("a held request neither stalls the loader nor counts as unmocked", async ({ page }) => {
    const held: State = { name: "selftest-loading", path: "/", settle: false, table: { "GET /api/voice": hold } };
    const started = Date.now();
    const opened = await openState(page, held, { width: 1280, apiDelay: 300 });
    await expect.poll(() => opened.calls.map((c) => c.key)).toContain("GET /api/voice");
    fired("held-request", { loadMs: Date.now() - started, calls: opened.calls.length, unmocked: opened.unmocked().length });
    expect(opened.unmocked()).toEqual([]);
    expect(await page.evaluate(() => document.readyState)).toBe("complete");
  });

  test("error and loading kinds need their message, recovery control and skeleton", async ({ page }) => {
    await openState(page, BASE, { width: 1280 });
    await page.evaluate(() => document.querySelectorAll('main [role="alert"], main [role="status"], main .skeleton').forEach((el) => el.remove()));
    const bare = await inspectState(page);
    await inject(page, '<p role="alert">Could not load settings. Check the connection and retry.</p><span class="skeleton" style="display:block;height:12px;width:120px"></span>');
    const dressed = await inspectState(page);
    await page.evaluate(() => document.querySelectorAll("main button, main a").forEach((el) => el.remove()));
    const stuck = await inspectState(page);
    fired("kinds", { bareAlerts: bare.alerts.length, alerts: dressed.alerts.length, skeletons: dressed.skeletons, recovery: stuck.recovery.length });
    expect(stateFailures(["error"], bare).join(" | ")).toContain('no role="alert" or status text');
    expect(stateFailures(["unavailable"], bare).join(" | ")).toContain('no role="alert" or status text');
    expect(stateFailures(["error"], dressed)).toEqual([]);
    expect(stateFailures(["error"], stuck).join(" | ")).toContain("no enabled button or link");
    expect(stateFailures(["loading"], bare).join(" | ")).toContain("aria-busy or skeleton");
    expect(stateFailures(["loading"], dressed).join(" | ")).toContain("a loading state shows an error");
  });
});

test.describe("selftest: front-loading", () => {
  test("the snapshot parser keeps names with quotes, colons and nesting", () => {
    const root = parseAria(
      [
        "- main:",
        '  - heading "Daily posts" [level=1]',
        '  - region "Step 1":',
        "    - 'button \"Save: it''s done\"'",
        '    - button "Quote \\"here\\"" [disabled]',
        '    - textbox "Topic":',
        "      - /placeholder: e.g. Why",
        '    - text: "Check result:"',
        "  - button",
      ].join("\n"),
    );
    const main = root.children[0];
    const region = main.children[1];
    fired("parser", { nodes: main.children.length + region.children.length });
    expect(main.children.map((n) => n.role)).toEqual(["heading", "region", "button"]);
    expect(main.children[0].attrs).toEqual(["level=1"]);
    expect(region.children.map((n) => n.name)).toEqual(["Save: it's done", 'Quote "here"', "Topic", ""]);
    expect(region.children[1].attrs).toEqual(["disabled"]);
    expect(region.children[2].props.placeholder).toBe("e.g. Why");
    expect(region.children[3].text).toBe("Check result:");
    expect(main.children[2].name).toBe("");
  });

  test("unnamed, filler and duplicate names are caught, separate list items are not", async ({ page }) => {
    await openState(page, BASE, { width: 1280 });
    const clean = auditNames(parseAria(await page.getByRole("main").ariaSnapshot()));
    await inject(
      page,
      [
        '<section aria-label="Selftest pair"><button type="button">Regenerate</button><button type="button">Regenerate</button></section>',
        "<ul><li><button type=\"button\">Copy draft</button></li><li><button type=\"button\">Copy draft</button></li></ul>",
        '<button type="button"><svg aria-hidden="true" width="8" height="8"></svg></button>',
        '<a href="#x">Click here</a><a href="#y">LinkedIn post</a><input type="text" />',
      ].join(""),
    );
    const audit = auditNames(parseAria(await page.getByRole("main").ariaSnapshot()));
    fired("names", { controls: audit.controls, unnamed: audit.unnamed.length, filler: audit.filler.length, duplicates: audit.duplicates.length });
    expect(audit.controls).toBe(clean.controls + 8);
    expect(audit.unnamed.length).toBe(clean.unnamed.length + 2);
    expect(audit.filler.length).toBe(clean.filler.length + 1);
    expect(audit.filler.join(" | ")).toContain("Click here");
    expect(audit.duplicates.length).toBe(clean.duplicates.length + 1);
    expect(audit.duplicates.join(" | ")).toContain('2 button controls named "Regenerate" share main > region "Selftest pair"');
  });

  test("a first heading below h1, weak alerts and truncated controls are caught", async ({ page }) => {
    await openState(page, BASE, { width: 1280 });
    await resize(page, 360, 900);
    await inject(page, "<h3>Before the title</h3>", "prepend");
    await inject(
      page,
      [
        '<p role="alert">Error: failed</p><p role="alert">Could not save the draft. Check the disk and retry.</p>',
        '<button type="button" id="selftest-cut" aria-label="Regenerate" style="display:block;width:5rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">Regenerate at this length</button>',
        '<button type="button" id="selftest-kept" style="display:block;width:14rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">Regenerate every draft at this length today</button>',
      ].join(""),
    );
    const audit = auditNames(parseAria(await page.getByRole("main").ariaSnapshot()));
    const dom = await inspectFront(page);
    const alerts = alertFailures(dom.alerts);
    const cuts = truncationFailures(dom.truncated.filter((t) => t.selector.includes("selftest-")));
    fired("alerts-and-truncation", { firstHeadingLevel: audit.firstHeadingLevel, weakAlerts: alerts.length, truncated: dom.truncated.length });
    expect(audit.firstHeadingLevel).toBe(3);
    expect(alerts).toEqual(['alert opens with filler: "Error: failed"', 'alert has 2 words, needs 4: "Error: failed"']);
    expect(cuts.join(" | ")).toContain("button#selftest-cut");
    expect(cuts.join(" | ")).toContain("is not in a title or accessible name");
    expect(cuts.join(" | ")).not.toContain("selftest-kept");
    expect(dom.truncated.find((t) => t.selector.includes("selftest-kept"))?.visible).toBeGreaterThanOrEqual(12);
  });
});

test.describe("selftest: hierarchy", () => {
  test("an extra primary action, a toggle in accent and a link in accent are told apart", async ({ page }) => {
    await openState(page, BASE, { width: 1280 });
    const before = await measureHierarchy(page);
    const accent = "background-color:var(--color-accent);color:var(--color-on-accent)";
    await inject(
      page,
      `<button type="button" id="selftest-primary" style="${accent}">Publish now</button><button type="button" role="switch" aria-checked="true" style="${accent}">Humanise</button><button type="button" style="background-color:var(--color-accent-soft)">Soft</button>`,
      "prepend",
    );
    const after = await measureHierarchy(page);
    const inView = (h: typeof after) => h.primaries.filter((p) => p.inView).length;
    fired("primary-actions", { before: inView(before), after: inView(after) });
    expect(after.accent).toMatch(/^rgb\(\d+ \d+ \d+\)$/);
    expect(inView(after)).toBe(inView(before) + 1);
    expect(after.primaries.map((p) => p.selector).join(" | ")).toContain("selftest-primary");
    expect(hierarchyFailures({ ...after, primaries: [{ selector: "a", inView: true }, { selector: "b", inView: true }] }).join(" | ")).toContain("2 primary actions in the first viewport");
    expect(hierarchyFailures({ ...after, primaries: [{ selector: "a", inView: true }, { selector: "b", inView: false }] }).join(" | ")).not.toContain("primary actions");
  });

  test("a second h1, text larger than the h1 and a skipped heading level are caught", async ({ page }) => {
    await openState(page, BASE, { width: 1280 });
    const before = await measureHierarchy(page);
    await inject(page, '<p id="selftest-big" style="font-size:96px">96</p><h2>Section</h2><h5 id="selftest-skip">Skipped levels</h5><h1>Another title</h1>');
    const after = await measureHierarchy(page);
    const failures = hierarchyFailures(after).join(" | ");
    fired("heading-order", { h1Before: before.h1, h1After: after.h1, "max:largestPx": after.largest?.size ?? 0 });
    expect(after.h1).toBe(before.h1 + 1);
    expect(failures).toContain(`expected exactly one h1, found ${after.h1}`);
    expect(failures).toContain("p#selftest-big");
    expect(failures).toContain('heading level jumps from h2 to h5 at "Skipped levels"');
  });
});

test.afterEach(async ({ page }) => {
  if (!page.isClosed() && page.url() !== "about:blank") await clear(page);
});
