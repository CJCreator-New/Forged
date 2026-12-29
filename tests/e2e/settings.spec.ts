import { expect as baseExpect, test, type Page, type Route } from "@playwright/test";
import { holdHydration, mockApi, type ApiTable } from "./helpers";
import { DEFAULTS, SETTINGS, patchBody, railTable, switchRows, type Features } from "./mocks/settings";

const expect = baseExpect.configure({ timeout: 15_000 });

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

async function openSettings(page: Page, opts: { extra?: ApiTable; patchStatus?: number } = {}) {
  const state = { current: clone(DEFAULTS) };
  const calls = await mockApi(page, {
    ...railTable(),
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
  await expect(page.getByRole("button", { name: "Save settings" })).toBeEnabled({ timeout: 30_000 });
  await expect(detailsLoading(page)).toHaveCount(0);
  return { calls, state };
}

const main = (page: Page) => page.getByRole("main");
const alert = (page: Page) => main(page).getByRole("alert").filter({ hasText: /\S/ });
const toasts = (page: Page) => page.getByRole("status", { name: "Notifications" });
const detailsLoading = (page: Page) => main(page).getByRole("status").filter({ hasText: "Loading key status, model routes and search usage…" });
const toggle = (page: Page, name: string) => main(page).getByRole("switch", { name, exact: true });
const GROUPS: [string, number][] = [
  ["Theme (theme)", 3],
  ["Corner", 3],
  ["Card", 3],
  ["Padding", 3],
  ["Variants per post (variants)", 3],
  ["Default length tier (length)", 3],
];
const radioGroup = (page: Page, group: string) => main(page).getByRole("radiogroup", { name: group, exact: true });
const radioIn = (page: Page, group: string, option: string) => radioGroup(page, group).getByRole("radio", { name: option, exact: true });
const openDetails = (page: Page, title: string) => main(page).locator("summary").filter({ hasText: title }).click();
const keysTable = (page: Page) => main(page).getByRole("table").first();
const keyStatus = (page: Page, env: string) => keysTable(page).getByRole("row", { name: new RegExp(env) }).getByRole("cell").last();
const patches = (calls: { key: string; body: unknown }[]) => calls.filter((c) => c.key === "PATCH /api/features");
const saveBar = (page: Page) => main(page).locator("form div").filter({ has: page.getByRole("button", { name: /^(Save settings|Saving…)$/ }) }).last();
const save = (page: Page) => page.getByRole("button", { name: "Save settings" }).click();
const saved = (page: Page) => expect(main(page).getByRole("status").filter({ hasText: "Saved settings to config/features.local.json." })).toBeVisible();

async function pick(page: Page, group: string, option: string) {
  await radioGroup(page, group).getByText(option, { exact: true }).click();
  await expect(radioIn(page, group, option)).toBeChecked();
}

test.describe("settings: load", () => {
  test("saved values are in the server-rendered form; only the key and model tables wait for /api/settings", async ({ page }) => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const calls = await mockApi(page, {
      ...railTable(),
      "GET /api/settings": async () => {
        await gate;
        return SETTINGS;
      },
    });
    const hydrate = await holdHydration(page);
    await page.goto("/settings", { waitUntil: "commit" });
    await expect(toggle(page, "Trend mode")).not.toBeChecked();
    await expect(toggle(page, "Humanise")).toBeChecked();
    await expect(page.getByRole("radio", { name: "Clean light" })).toBeChecked();
    await expect(page.getByRole("button", { name: "Save settings" })).toBeEnabled();
    hydrate();
    await expect(detailsLoading(page)).toBeVisible();
    await expect(toggle(page, "Trend mode")).toBeEnabled();
    await expect(main(page).getByRole("region", { name: "API keys" }).first()).toHaveAttribute("aria-busy", "true");
    await expect(keysTable(page).getByText(/^(Set|Missing)$/)).toHaveCount(0);
    release();
    await expect(detailsLoading(page)).toHaveCount(0);
    await expect(keyStatus(page, "OPENROUTER_API_KEY")).toHaveText("Set");
    await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
    await expect(page).toHaveTitle(/Settings/);
    expect(patches(calls)).toHaveLength(0);
  });

  test("settings load failure falls back to a default message", async ({ page }) => {
    await mockApi(page, {
      ...railTable(),
      "GET /api/settings": async (route: Route) => {
        await route.fulfill({ status: 500, body: "not json" });
      },
    });
    await page.goto("/settings");
    await expect(alert(page)).toContainText("Could not load settings details.");
    await expect(alert(page).getByRole("button", { name: "Try again" })).toBeEnabled();
    await expect(keyStatus(page, "OPENROUTER_API_KEY")).toHaveText("Unknown");
  });

  test("network failure shows the app-unreachable message", async ({ page }) => {
    await mockApi(page, {
      ...railTable(),
      "GET /api/settings": async (route: Route) => {
        await route.abort();
      },
    });
    await page.goto("/settings");
    await expect(alert(page)).toContainText("Could not reach the app. Is it still running?");
  });

  test("a failed details load can be retried while features stay usable", async ({ page }) => {
    let healthy = false;
    const { calls } = await openSettings(page, {
      extra: {
        "GET /api/settings": async (route: Route) => {
          if (!healthy) return route.fulfill({ status: 500, json: { error: "Could not load workspace settings." } });
          await route.fulfill({ json: SETTINGS });
        },
      },
    });
    await expect(alert(page)).toContainText("Could not load workspace settings.");
    await toggle(page, "Icons").check();
    await save(page);
    await saved(page);
    expect(patches(calls).map((c) => c.body)).toEqual([patchBody({ ...DEFAULTS, icons: true })]);
    await expect(alert(page)).toContainText("Could not load workspace settings.");

    healthy = true;
    await alert(page).getByRole("button", { name: "Try again" }).click();
    await expect(keyStatus(page, "OPENROUTER_API_KEY")).toHaveText("Set");
    await expect(alert(page)).toHaveCount(0);
    await expect(main(page).getByRole("table")).toHaveCount(2);
  });

  test("each radio group is reachable by role and accessible name", async ({ page }) => {
    await openSettings(page);
    await openDetails(page, "Carousel styling");
    await openDetails(page, "Logo overlay");
    for (const [name, count] of GROUPS) {
      const group = radioGroup(page, name);
      await expect(group).toHaveCount(1);
      await expect(group.getByRole("radio")).toHaveCount(count);
    }
    await expect(page.getByRole("group", { name: "Logo overlay (logo)" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Performance loop (performance_loop)" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Drafting", exact: true })).toBeVisible();
    await expect(page.getByRole("group", { name: "Carousel", exact: true })).toBeVisible();
  });

  test("styling and logo details stay collapsed until opened and summarise the chosen values", async ({ page }) => {
    await openSettings(page);
    await expect(radioGroup(page, "Corner")).toHaveCount(0);
    await expect(toggle(page, "Logo enabled")).toHaveCount(0);
    await expect(main(page).getByText("Rounded, flat, medium padding", { exact: true })).toBeVisible();
    await expect(main(page).getByText("Off, top right, small, opacity 1.00, cover and closing slides", { exact: true })).toBeVisible();
    await openDetails(page, "Carousel styling");
    await pick(page, "Card", "Shadow");
    await expect(main(page).getByText("Rounded, shadow, medium padding", { exact: true })).toBeVisible();
    await openDetails(page, "Carousel styling");
    await expect(radioGroup(page, "Card")).toHaveCount(0);
    await expect(main(page).locator("summary").filter({ hasText: "Carousel styling" })).toContainText("Unsaved");
    await save(page);
    await saved(page);
    await expect(main(page).getByText("Rounded, shadow, medium padding", { exact: true })).toBeVisible();
    await expect(main(page).locator("summary").filter({ hasText: "Carousel styling" })).not.toContainText("Unsaved");
  });

  test("default and current values are shown for each switch", async ({ page }) => {
    await openSettings(page);
    const humanise = toggle(page, "Humanise");
    await expect(humanise).toBeChecked();
    await expect(humanise).toHaveAccessibleDescription(/On by default\.$/);
    await expect(toggle(page, "Trend mode")).not.toBeChecked();
    await expect(toggle(page, "Trend mode")).toHaveAccessibleDescription(/Off by default\.$/);
    await expect(saveBar(page)).toContainText("No unsaved changes");

    await humanise.uncheck();
    await expect(humanise).toHaveAccessibleDescription(/On by default\. Unsaved change\.$/);
    await expect(saveBar(page)).toContainText("1 unsaved change");
    await expect(saveBar(page)).toContainText("Humanise");
    await save(page);
    await saved(page);
    await expect(humanise).toHaveAccessibleDescription(/On by default\.$/);
    await expect(main(page).getByText("Unsaved", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Saved in config/features.local.json")).toBeVisible();
    await expect(humanise).not.toBeChecked();
  });

  test("unsaved changes are counted, named and cleared when reverted", async ({ page }) => {
    const { calls } = await openSettings(page);
    await toggle(page, "Trend mode").check();
    await pick(page, "Default length tier (length)", "Long");
    await page.getByLabel("Minimum logged posts (min_posts)").fill("30");
    await expect(saveBar(page)).toContainText("3 unsaved changes");
    await expect(saveBar(page)).toContainText("Trend mode, Default length tier, Performance loop");
    await expect(main(page).getByText("Unsaved", { exact: true })).toHaveCount(2);

    await toggle(page, "Trend mode").uncheck();
    await pick(page, "Default length tier (length)", "Medium");
    await page.getByLabel("Minimum logged posts (min_posts)").fill("20");
    await expect(saveBar(page)).toContainText("No unsaved changes");
    await expect(main(page).getByText("Unsaved", { exact: true })).toHaveCount(0);
    expect(patches(calls)).toHaveLength(0);
  });

  test("the section list links to every section", async ({ page }) => {
    await openSettings(page);
    const nav = page.getByRole("navigation", { name: "Settings sections" });
    await expect(nav.getByRole("link")).toHaveText(["Features", "Drafting", "Carousel", "Performance loop", "API keys", "Models", "Search usage"]);
    await expect(nav.getByRole("link", { name: "Drafting" })).toHaveAttribute("aria-current", "location");
    await nav.getByRole("link", { name: "Models" }).click();
    await expect(page).toHaveURL(/#models$/);
    await expect(main(page).getByRole("heading", { name: "Models", exact: true })).toBeInViewport();
    await expect(nav.getByRole("link", { name: "Models" })).toHaveAttribute("aria-current", "location");
    await expect(nav.getByRole("link", { name: "Drafting" })).not.toHaveAttribute("aria-current", "location");
    await nav.getByRole("link", { name: "Carousel" }).click();
    await expect(page).toHaveURL(/#carousel$/);
    await expect(main(page).getByRole("heading", { name: "Carousel", exact: true })).toBeInViewport();
    await expect(nav.getByRole("link", { name: "Carousel" })).toHaveAttribute("aria-current", "location");
    await expect(nav.locator("[aria-current]")).toHaveCount(1);
    await page.mouse.move(640, 360);
    await page.mouse.wheel(0, 5000);
    await expect(nav.getByRole("link", { name: "Search usage" })).toHaveAttribute("aria-current", "location");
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
      const box = toggle(page, label);
      const was = await box.isChecked();
      await box.click();
      await expect(box).toBeChecked({ checked: !was });
      expect(patches(calls)).toHaveLength(0);
      await save(page);
      await saved(page);
      await expect(toasts(page).getByText("Saved settings", { exact: true })).toBeVisible();
      expect(patches(calls).map((c) => c.body)).toEqual([patchBody({ ...DEFAULTS, [key]: !was })]);
      await expect(box).toBeChecked({ checked: !was });
    });
  }

  test("theme, styling, variants and length radios", async ({ page }) => {
    const { calls } = await openSettings(page);
    await openDetails(page, "Carousel styling");
    await pick(page, "Theme (theme)", "Warm paper");
    await pick(page, "Corner", "Very rounded");
    await pick(page, "Card", "Shadow");
    await pick(page, "Padding", "Large");
    await pick(page, "Variants per post (variants)", "1 (Off)");
    await pick(page, "Default length tier (length)", "Long");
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
      const { calls } = await openSettings(page);
      if (v === 2) {
        await pick(page, "Variants per post (variants)", "3");
        await save(page);
        await saved(page);
      }
      await pick(page, "Variants per post (variants)", v === 1 ? "1 (Off)" : String(v));
      await save(page);
      await saved(page);
      expect((patches(calls).at(-1)!.body as Features).variants).toBe(v);
    });
  }

  test("logo controls", async ({ page }) => {
    const { calls } = await openSettings(page);
    await openDetails(page, "Logo overlay");
    await toggle(page, "Logo enabled").check();
    await toggle(page, "Show on all slides").check();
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
    await expect(main(page).getByText("On, bottom left, large, opacity 0.75, every slide", { exact: true })).toBeVisible();
  });

  test("performance loop toggle and numeric inputs", async ({ page }) => {
    const { calls } = await openSettings(page);
    await toggle(page, "Performance ranking enabled").uncheck();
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
      await expect(alert(page)).toHaveCount(0);
      expect(patches(calls)).toHaveLength(0);
    });
  }

  for (const [label, message] of [
    [MIN_POSTS, "Minimum logged posts must be a whole number of at least 1."],
    [MIN_GROUP, "Minimum posts per group must be a whole number of at least 1."],
  ] as const) {
    test(`empty ${label.split(" (")[1].replace(")", "")} shows the in-page error, no request`, async ({ page }) => {
      const { calls } = await openSettings(page);
      const input = page.getByLabel(label);
      await input.fill("");
      await save(page);
      await expect(alert(page)).toHaveText(message);
      await expect(input).toHaveAttribute("aria-invalid", "true");
      await expect(input).toBeFocused();
      expect(patches(calls)).toHaveLength(0);
      await input.fill("7");
      await expect(alert(page)).toHaveCount(0);
    });
  }

  test("failed PATCH shows the server error and keeps the last saved values", async ({ page }) => {
    const { calls } = await openSettings(page, { patchStatus: 400 });
    await toggle(page, "Icons").check();
    await save(page);
    await expect(alert(page)).toHaveText("Variants must be 1, 2 or 3.");
    expect(patches(calls)).toHaveLength(1);
    await expect(toggle(page, "Icons")).toBeChecked();
    await expect(toggle(page, "Icons")).toHaveAccessibleDescription(/Off by default\. Unsaved change\.$/);
    await expect(saveBar(page)).toContainText("1 unsaved change");
    await expect(main(page).getByRole("status").filter({ hasText: "Saved settings" })).toHaveCount(0);
    await expect(toasts(page).getByText("Saved settings")).toHaveCount(0);
  });

  test("controls are disabled while saving and the button says Saving…", async ({ page }) => {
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
    await expect(page.getByRole("button", { name: "Saving…" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Reset to defaults" })).toBeDisabled();
    await expect(toggle(page, "Trend mode")).toBeDisabled();
    await expect(radioIn(page, "Variants per post (variants)", "3")).toBeDisabled();
    await expect(page.getByLabel("Minimum logged posts (min_posts)")).toBeDisabled();
    release();
    await expect(page.getByRole("button", { name: "Save settings" })).toBeEnabled();
  });

  test("Reset to defaults PATCHes the default values", async ({ page }) => {
    const { calls } = await openSettings(page);
    await toggle(page, "Trend mode").check();
    await pick(page, "Variants per post (variants)", "3");
    await pick(page, "Theme (theme)", "Dark tech");
    await save(page);
    await saved(page);
    await expect(toggle(page, "Trend mode")).toBeChecked();
    await page.getByRole("button", { name: "Reset to defaults" }).click();
    await expect(main(page).getByRole("status").filter({ hasText: "Reset all features to their defaults." })).toBeVisible();
    expect(patches(calls).map((c) => c.body)).toEqual([
      patchBody({ ...DEFAULTS, trend_mode: true, variants: 3, theme: "dark-tech" }),
      patchBody(DEFAULTS),
    ]);
    await expect(toggle(page, "Trend mode")).not.toBeChecked();
    await expect(page.getByRole("radio", { name: "Clean light" })).toBeChecked();
  });

  test("a reset can be undone from the toast", async ({ page }) => {
    const { calls } = await openSettings(page);
    const changed = { ...DEFAULTS, trend_mode: true, variants: 3 as const };
    await toggle(page, "Trend mode").check();
    await pick(page, "Variants per post (variants)", "3");
    await save(page);
    await saved(page);
    await page.getByRole("button", { name: "Reset to defaults" }).click();
    await expect(toggle(page, "Trend mode")).not.toBeChecked();
    await toasts(page).getByRole("button", { name: "Undo" }).press("Enter");
    await expect(main(page).getByRole("status").filter({ hasText: "Restored your previous settings." })).toBeVisible();
    await expect(toggle(page, "Trend mode")).toBeChecked();
    await expect(radioIn(page, "Variants per post (variants)", "3")).toBeChecked();
    expect(patches(calls).map((c) => c.body)).toEqual([patchBody(changed), patchBody(DEFAULTS), patchBody(changed)]);
  });
});

test.describe("settings: keys, models, search calls", () => {
  test("key table shows presence only, never values", async ({ page }) => {
    await openSettings(page);
    await expect(keyStatus(page, "OPENROUTER_API_KEY")).toHaveText("Set");
    await expect(keyStatus(page, "ANTHROPIC_API_KEY")).toHaveText("Missing");
    await expect(keyStatus(page, "OPENAI_API_KEY")).toHaveText("Missing");
    await expect(keyStatus(page, "TAVILY_API_KEY")).toHaveText("Set");
    await expect(keyStatus(page, "FIRECRAWL_API_KEY")).toHaveText("Missing");
    await expect(main(page).getByText(".env.local")).toBeVisible();
    await expect(keysTable(page).getByRole("textbox")).toHaveCount(0);
  });

  test("a key field that is not exactly true reads as Missing", async ({ page }) => {
    await openSettings(page, {
      extra: { "GET /api/settings": { ...SETTINGS, keys: { openrouter: "sk-or-leaked-value", anthropic: 1 } } },
    });
    await expect(page.getByText("sk-or-leaked-value")).toHaveCount(0);
    await expect(keyStatus(page, "OPENROUTER_API_KEY")).toHaveText("Missing");
    await expect(keyStatus(page, "ANTHROPIC_API_KEY")).toHaveText("Missing");
  });

  test("model routing lists known tasks first, then unknown, with fallbacks", async ({ page }) => {
    await openSettings(page);
    const rows = main(page).getByRole("table").nth(1).getByRole("row");
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(1)).toContainText("ideas");
    await expect(rows.nth(1)).toContainText("openrouter:google/gemma-4-31b-it:free");
    await expect(rows.nth(1).getByRole("cell").nth(2).getByRole("listitem")).toHaveText([
      "openrouter:nvidia/nemotron-3.5-lightning:free",
      "openrouter:google/gemma-4-26b-a4b-it:free",
    ]);
    await expect(rows.nth(2)).toContainText("variants");
    await expect(rows.nth(2).getByRole("cell").nth(2)).toHaveText("None");
    await expect(rows.nth(3)).toContainText("custom_task");
    await expect(rows.nth(3).getByRole("cell").nth(2).getByRole("listitem")).toHaveText(["openrouter:x/y:free"]);
  });

  test("no model routes shows an empty-state message", async ({ page }) => {
    await openSettings(page, { extra: { "GET /api/settings": { ...SETTINGS, models: {} } } });
    await expect(page.getByText("No model routes found")).toBeVisible();
    await expect(main(page).getByText("config/models.json").last()).toBeVisible();
    await expect(main(page).getByRole("table")).toHaveCount(1);
  });

  test("session search call counters", async ({ page }) => {
    await openSettings(page);
    const section = main(page).getByRole("region", { name: "Search usage" });
    await expect(section.getByRole("term")).toHaveText(["Tavily searches", "Firecrawl scrapes", "Total calls"]);
    await expect(section.getByRole("definition")).toHaveText(["4", "1", "5"]);
    await expect(section).toContainText("since the app last started");
  });
});
