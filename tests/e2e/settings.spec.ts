import { expect as baseExpect, test, type Page, type Route } from "@playwright/test";
import { mockApi, type ApiTable } from "./helpers";
import { DEFAULTS, SETTINGS, patchBody, railTable, switchRows, type Features } from "./mocks/settings";

// Shared next dev server: first visits compile pages, so allow for load from other suites.
const expect = baseExpect.configure({ timeout: 15_000 });

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

/** Simulated server: GET /api/features reflects the last successful PATCH. */
async function openSettings(page: Page, opts: { current?: Features; extra?: ApiTable; patchStatus?: number } = {}) {
  const state = { current: clone(opts.current ?? DEFAULTS) };
  const calls = await mockApi(page, {
    ...railTable({ features: state.current }),
    "GET /api/features": () => switchRows(state.current),
    "GET /api/settings": SETTINGS,
    "PATCH /api/features": async (route: Route, body: unknown) => {
      if (opts.patchStatus && opts.patchStatus !== 200) {
        await route.fulfill({ status: opts.patchStatus, json: { error: "Variants must be 1, 2 or 3." } });
        return;
      }
      state.current = { ...state.current, ...(body as Features) };
      return { ok: true, message: "Saved." };
    },
    ...opts.extra,
  });
  await page.goto("/settings");
  // Generous: the first visit compiles the page in next dev, slower when other suites share the server.
  await expect(page.getByRole("button", { name: "Save settings" })).toBeEnabled({ timeout: 30_000 });
  return { calls, state };
}

// Scoped to <main>: Next's route announcer is also role=alert.
const alert = (page: Page) => page.getByRole("main").getByRole("alert");
/** Radio groups: each feature fieldset is a named group; the styling sub-groups are named radiogroups. */
const GROUPS: ["group" | "radiogroup", string, number][] = [
  ["group", "Theme (theme)", 3],
  ["radiogroup", "Corner", 3],
  ["radiogroup", "Card", 3],
  ["radiogroup", "Padding", 3],
  ["group", "Variants per post (variants)", 3],
  ["group", "Default length tier (length)", 3],
];
const radioIn = (page: Page, role: "group" | "radiogroup", group: string, option: string) =>
  page.getByRole(role, { name: group, exact: true }).getByRole("radio", { name: option, exact: true });
/** Innermost element that holds a switch's checkbox and its Default/Current readout. */
const switchCard = (page: Page, label: string) =>
  page.locator("div").filter({ has: page.getByRole("checkbox", { name: label, exact: true }) }).filter({ hasText: "Current:" }).last();
const patches = (calls: { key: string; body: unknown }[]) => calls.filter((c) => c.key === "PATCH /api/features");
const save = (page: Page) => page.getByRole("button", { name: "Save settings" }).click();
const saved = (page: Page) => expect(page.getByRole("status").filter({ hasText: "Saved settings to config/features.json." })).toBeVisible();

test.describe("settings: load", () => {
  test("shows loading state, then loaded form with current values", async ({ page }) => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    await mockApi(page, {
      ...railTable(),
      "GET /api/features": async () => {
        await gate;
        return switchRows({ ...DEFAULTS, trend_mode: true, theme: "dark-tech" });
      },
      "GET /api/settings": SETTINGS,
    });
    await page.goto("/settings");
    await expect(page.getByRole("status").filter({ hasText: "Loading settings..." })).toBeVisible();
    await expect(page.getByRole("button", { name: "Save settings" })).toBeDisabled();
    await expect(page.getByRole("checkbox", { name: "Trend mode" })).toBeDisabled();
    release();
    await expect(page.getByRole("status").filter({ hasText: "Loading settings..." })).toHaveCount(0);
    await expect(page.getByRole("checkbox", { name: "Trend mode" })).toBeChecked();
    await expect(page.getByRole("radio", { name: "Dark tech" })).toBeChecked();
    await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
  });

  test("feature load failure shows the server error message", async ({ page }) => {
    await mockApi(page, {
      ...railTable(),
      "GET /api/features": async (route: Route) => {
        await route.fulfill({ status: 500, json: { error: "features.json is not valid JSON." } });
      },
      "GET /api/settings": SETTINGS,
    });
    await page.goto("/settings");
    await expect(alert(page)).toHaveText("features.json is not valid JSON.");
  });

  test("settings load failure falls back to a default message", async ({ page }) => {
    await mockApi(page, {
      ...railTable(),
      "GET /api/settings": async (route: Route) => {
        await route.fulfill({ status: 500, body: "not json" });
      },
    });
    await page.goto("/settings");
    await expect(alert(page)).toHaveText("Could not load settings details.");
  });

  test("network failure shows the app-unreachable message", async ({ page }) => {
    await mockApi(page, {
      ...railTable(),
      "GET /api/features": async (route: Route) => {
        await route.abort();
      },
      "GET /api/settings": SETTINGS,
    });
    await page.goto("/settings");
    await expect(alert(page)).toHaveText("Could not reach the app. Is it still running?");
  });

  test("each radio group is reachable by role and accessible name", async ({ page }) => {
    await openSettings(page);
    for (const [role, name, count] of GROUPS) {
      const group = page.getByRole(role, { name, exact: true });
      await expect(group).toHaveCount(1);
      await expect(group.getByRole("radio")).toHaveCount(count);
    }
    // Non-radio fieldsets are named too.
    await expect(page.getByRole("group", { name: "Logo overlay (logo)" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Performance loop (performance_loop)" })).toBeVisible();
  });

  test("default and current values are shown for each switch", async ({ page }) => {
    await openSettings(page, { current: { ...DEFAULTS, humanise: false } });
    await expect(switchCard(page, "Humanise")).toContainText("Default: On · Current: Off");
    await expect(switchCard(page, "Trend mode")).toContainText("Default: Off · Current: Off");
    await expect(page.getByText("Saved in config/features.json")).toBeVisible();
    await expect(page.getByRole("checkbox", { name: "Humanise" })).not.toBeChecked();
  });
});

test.describe("settings: switches send the full feature state", () => {
  const SWITCHES: [string, keyof Features][] = [
    ["Trend mode", "trend_mode"],
    ["Humanise", "humanise"],
    ["Carousel rendering", "carousel_render"],
    ["Icons", "icons"],
    ["Linter soft warnings", "linter_soft_warnings"],
  ];
  for (const [label, key] of SWITCHES) {
    test(`toggling "${label}" PATCHes ${key}`, async ({ page }) => {
      const { calls } = await openSettings(page);
      const box = page.getByRole("checkbox", { name: label, exact: true });
      const was = await box.isChecked();
      await box.click();
      await expect(box).toBeChecked({ checked: !was });
      expect(patches(calls)).toHaveLength(0); // nothing is saved until Save
      await save(page);
      await saved(page);
      expect(patches(calls).map((c) => c.body)).toEqual([patchBody({ ...DEFAULTS, [key]: !was })]);
      // The page re-reads features after a save.
      await expect(box).toBeChecked({ checked: !was });
    });
  }

  test("theme, styling, variants and length radios", async ({ page }) => {
    const { calls } = await openSettings(page);
    await radioIn(page, "group", "Theme (theme)", "Warm paper").check();
    await radioIn(page, "radiogroup", "Corner", "Very rounded").check();
    await radioIn(page, "radiogroup", "Card", "Shadow").check();
    await radioIn(page, "radiogroup", "Padding", "Large").check();
    await radioIn(page, "group", "Variants per post (variants)", "1 (Off)").check();
    await radioIn(page, "group", "Default length tier (length)", "Long").check();
    await save(page);
    await saved(page);
    expect(patches(calls)[0].body).toEqual(
      patchBody({
        ...DEFAULTS,
        theme: "warm-paper",
        styling: { corner: "very-rounded", card: "shadow", padding: "large" },
        variants: 1,
        length: "long",
      }),
    );
  });

  for (const v of [1, 2, 3] as const) {
    test(`variants ${v} is sent as a number`, async ({ page }) => {
      const { calls } = await openSettings(page, { current: { ...DEFAULTS, variants: v === 2 ? 3 : 2 } });
      await radioIn(page, "group", "Variants per post (variants)", v === 1 ? "1 (Off)" : String(v)).check();
      await save(page);
      await saved(page);
      expect((patches(calls)[0].body as Features).variants).toBe(v);
    });
  }

  test("logo controls", async ({ page }) => {
    const { calls } = await openSettings(page);
    await page.getByRole("checkbox", { name: "Logo enabled" }).check();
    await page.getByRole("checkbox", { name: "Show on all slides" }).check();
    await page.getByRole("combobox", { name: "Corner", exact: true }).selectOption("bottom-left");
    await page.getByRole("combobox", { name: "Size", exact: true }).selectOption("large");
    await page.getByLabel(/Opacity/).fill("0.75");
    await expect(page.getByLabel(/Opacity/)).toHaveValue("0.75");
    await expect(page.getByText("0.75", { exact: true })).toBeVisible();
    await save(page);
    await saved(page);
    expect(patches(calls)[0].body).toEqual(
      patchBody({ ...DEFAULTS, logo: { enabled: true, corner: "bottom-left", size: "large", opacity: 0.75, all_slides: true } }),
    );
  });

  test("performance loop toggle and numeric inputs", async ({ page }) => {
    const { calls } = await openSettings(page);
    await page.getByRole("checkbox", { name: "Performance ranking enabled" }).uncheck();
    await page.getByLabel("Minimum logged posts (min_posts)").fill("25");
    await page.getByLabel("Minimum posts per topic/format group (min_group)").fill("4");
    await save(page);
    await saved(page);
    expect(patches(calls)[0].body).toEqual(
      patchBody({ ...DEFAULTS, performance_loop: { enabled: false, min_posts: 25, min_group: 4 } }),
    );
  });
});

test.describe("settings: validation and failures", () => {
  const MIN_POSTS = "Minimum logged posts (min_posts)";
  const MIN_GROUP = "Minimum posts per topic/format group (min_group)";

  // Current behaviour: the inputs have min=1 step=1, so the browser blocks submit for 0, decimals and
  // negatives before the page's own check runs. No request is sent and no in-page alert appears.
  const NATIVE_INVALID: [string, string][] = [
    [MIN_POSTS, "0"],
    [MIN_POSTS, "2.5"],
    [MIN_GROUP, "0"],
    [MIN_GROUP, "-3"],
  ];
  for (const [label, value] of NATIVE_INVALID) {
    test(`${label.split(" (")[1].replace(")", "")}="${value}" is blocked by native validation, no request`, async ({ page }) => {
      const { calls } = await openSettings(page);
      const input = page.getByLabel(label);
      await input.fill(value);
      await save(page);
      expect(await input.evaluate((el) => (el as HTMLInputElement).validity.valid)).toBe(false);
      await expect(alert(page)).toHaveText("");
      expect(patches(calls)).toHaveLength(0);
    });
  }

  // An empty field passes native validation (not required) and reaches the page's own check.
  for (const [label, message] of [
    [MIN_POSTS, "Performance loop min_posts must be an integer of at least 1."],
    [MIN_GROUP, "Performance loop min_group must be an integer of at least 1."],
  ] as const) {
    test(`empty ${label.split(" (")[1].replace(")", "")} shows the in-page error, no request`, async ({ page }) => {
      const { calls } = await openSettings(page);
      await page.getByLabel(label).fill("");
      await save(page);
      await expect(alert(page)).toHaveText(message);
      expect(patches(calls)).toHaveLength(0);
    });
  }

  test("failed PATCH shows the server error and keeps the last saved values", async ({ page }) => {
    const { calls } = await openSettings(page, { patchStatus: 400 });
    await page.getByRole("checkbox", { name: "Icons" }).check();
    await save(page);
    await expect(alert(page)).toHaveText("Variants must be 1, 2 or 3.");
    expect(patches(calls)).toHaveLength(1);
    // The form keeps the unsaved edit; the "Current" readout still shows the saved value.
    await expect(page.getByRole("checkbox", { name: "Icons" })).toBeChecked();
    const iconsCard = switchCard(page, "Icons");
    await expect(iconsCard).toContainText("Current: Off");
    await expect(page.getByRole("status").filter({ hasText: "Saved settings" })).toHaveCount(0);
  });

  test("controls are disabled while saving and the button says Saving...", async ({ page }) => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    await openSettings(page, {
      extra: {
        "PATCH /api/features": async () => {
          await gate;
          return { ok: true };
        },
      },
    });
    await save(page);
    await expect(page.getByRole("button", { name: "Saving..." })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Reset to defaults" })).toBeDisabled();
    await expect(page.getByRole("checkbox", { name: "Trend mode" })).toBeDisabled();
    release();
    await expect(page.getByRole("button", { name: "Save settings" })).toBeEnabled();
  });

  test("Reset to defaults PATCHes the default values", async ({ page }) => {
    const current: Features = { ...DEFAULTS, trend_mode: true, variants: 3, theme: "dark-tech" };
    const { calls } = await openSettings(page, { current });
    await page.getByRole("button", { name: "Reset to defaults" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Reset all switches to default values." })).toBeVisible();
    expect(patches(calls).map((c) => c.body)).toEqual([patchBody(DEFAULTS)]);
    await expect(page.getByRole("checkbox", { name: "Trend mode" })).not.toBeChecked();
    await expect(page.getByRole("radio", { name: "Clean light" })).toBeChecked();
  });
});

test.describe("settings: keys, models, search calls", () => {
  test("key table shows presence only, never values", async ({ page }) => {
    await openSettings(page);
    const table = page.getByRole("table").first();
    const status = (env: string) => table.getByRole("row", { name: new RegExp(env) }).getByRole("cell").nth(2);
    await expect(status("OPENROUTER_API_KEY")).toHaveText("Configured");
    await expect(status("ANTHROPIC_API_KEY")).toHaveText("Not set");
    await expect(status("OPENAI_API_KEY")).toHaveText("Not set");
    await expect(status("TAVILY_API_KEY")).toHaveText("Configured");
    await expect(status("FIRECRAWL_API_KEY")).toHaveText("Not set");
  });

  test("a key field that is not exactly true reads as Not set", async ({ page }) => {
    await openSettings(page, {
      extra: { "GET /api/settings": { ...SETTINGS, keys: { openrouter: "sk-or-leaked-value", anthropic: 1 } } },
    });
    await expect(page.getByText("sk-or-leaked-value")).toHaveCount(0);
    const table = page.getByRole("table").first();
    await expect(table.getByRole("row", { name: /OPENROUTER_API_KEY/ })).toContainText("Not set");
  });

  test("model routing lists known tasks first, then unknown, with fallbacks", async ({ page }) => {
    await openSettings(page);
    const rows = page.getByRole("table").nth(1).getByRole("row");
    await expect(rows).toHaveCount(4); // header + 3
    await expect(rows.nth(1)).toContainText("ideas");
    await expect(rows.nth(1)).toContainText("openrouter:google/gemma-4-31b-it:free");
    await expect(rows.nth(1)).toContainText("openrouter:nvidia/nemotron-3.5-lightning:free, openrouter:google/gemma-4-26b-a4b-it:free");
    await expect(rows.nth(2)).toContainText("variants");
    await expect(rows.nth(2).getByRole("cell").nth(2)).toHaveText("None");
    await expect(rows.nth(3)).toContainText("custom_task");
  });

  test("no model routes shows an empty-state message", async ({ page }) => {
    await openSettings(page, { extra: { "GET /api/settings": { ...SETTINGS, models: {} } } });
    await expect(page.getByText("No model routes found in config/models.json.")).toBeVisible();
  });

  test("session search call counters", async ({ page }) => {
    await openSettings(page);
    const section = page.locator("section", { has: page.getByRole("heading", { name: /Session search/ }) });
    await expect(section).toContainText("Tavily4");
    await expect(section).toContainText("Firecrawl1");
    await expect(section).toContainText("Total5");
  });
});
