import { expect, test, type Page, type Route } from "@playwright/test";
import { holdHydration, mockApi, type ApiTable } from "./helpers";
import { DATE, DECK_OK, EXPORT_JSON, LOGO_MESSAGES, NO_LOGO, PNG_LOGO, RENDER_OK, featureRows } from "./mocks/carousel";

const URL_WITH_DATE = `/carousel?date=${DATE}`;
const URL_PREFILLED = `/carousel?date=2026-12-01&topic=AI%20ops&angle=Ops%20teams%20automate&format=carousel`;
const SAVED = "Saved your defaults.";
const SAVE_OK = { ok: true, message: "Saved." };
const RENDER_OFF = "Off. Slides and images cannot be made until this is on and saved.";
const HEX_HINT = "Use six characters after the #, like #1a2b3c.";

const SWITCHES = {
  render: ["Rendering", "Carousel rendering"],
  icons: ["Icons", "Add icons to slides"],
  logo: ["Logo", "Add the logo to slides"],
} as const;
type SwitchKey = keyof typeof SWITCHES;
type Stage = "Look" | "Slides" | "Render";

function baseTable(extra: ApiTable = {}): ApiTable {
  return { "GET /api/features": featureRows(), "GET /api/logo": NO_LOGO, ...extra };
}

type Calls = Awaited<ReturnType<typeof mockApi>>;
const loadCalls = new WeakMap<Calls, Calls>();

const controls = (page: Page) => page.getByRole("group", { name: "Carousel controls" });
const stages = (page: Page) => page.getByRole("list", { name: "Carousel stages" });
const preview = (page: Page) => page.getByRole("complementary", { name: "Live 4:5 slide preview" });
const toasts = (page: Page) => page.getByRole("status", { name: "Notifications" });
const saveButton = (page: Page) => page.getByRole("button", { name: "Save as defaults" });
const makeButton = (page: Page) => page.getByRole("button", { name: "Make the slides" });
const renderButton = (page: Page) => page.getByRole("button", { name: "Render images" });
const exportButton = (page: Page) => page.getByRole("button", { name: "Export deck" });
const toggle = (page: Page, key: SwitchKey) => page.getByRole("switch", { name: SWITCHES[key][1], includeHidden: true });

async function ready(page: Page) {
  await expect(controls(page)).toHaveAttribute("aria-busy", "false", { timeout: 20_000 });
  await page.waitForLoadState("networkidle");
}

async function open(page: Page, table: ApiTable, url = URL_WITH_DATE): Promise<Calls> {
  const all = await mockApi(page, table);
  await page.goto(url);
  await ready(page);
  const start = all.length;
  const after = new Proxy(all, {
    get(target, prop, recv) {
      const view = target.slice(start);
      const v = Reflect.get(view, prop, recv === after ? view : recv);
      return typeof v === "function" ? v.bind(view) : v;
    },
  }) as Calls;
  loadCalls.set(after, all.slice(0, start));
  return after;
}

const deferred = () => {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  return { gate, release };
};

async function goTo(page: Page, stage: Stage) {
  await stages(page).getByRole("button", { name: stage }).click();
  await expect(stages(page).getByRole("listitem").filter({ hasText: stage })).toHaveAttribute("aria-current", "step");
}

async function openSection(page: Page, name: string) {
  const details = page.locator("details").filter({ has: page.locator("summary", { hasText: name }) });
  if ((await details.getAttribute("open")) === null) await details.locator("summary").click();
  await expect(details).toHaveAttribute("open", "");
  return details;
}

const pick = (page: Page, group: string, option: string) => page.getByRole("radiogroup", { name: group }).getByText(option, { exact: true }).click();

async function fillDeckForm(page: Page) {
  await goTo(page, "Slides");
  await page.getByLabel("Topic").fill("AI ops");
  await page.getByLabel("Angle title").fill("Ops teams automate the wrong step");
}

async function turnOn(page: Page, keys: SwitchKey[]) {
  for (const key of keys) {
    await openSection(page, SWITCHES[key][0]);
    await toggle(page, key).check();
  }
}

async function saveSwitches(page: Page, keys: SwitchKey[]) {
  await turnOn(page, keys);
  await saveButton(page).click();
  await expect(toasts(page).getByText(SAVED)).toBeVisible();
}

async function expectDefaultSwitches(page: Page) {
  for (const key of ["render", "icons", "logo"] as const) await expect(toggle(page, key)).not.toBeChecked();
  await expect(page.getByRole("radio", { name: "Clean light" })).toBeChecked();
  await expect(page.getByRole("radio", { name: "Rounded", exact: true })).toBeChecked();
  await expect(page.getByRole("radio", { name: "Flat" })).toBeChecked();
  await expect(page.getByRole("radio", { name: "Medium" })).toBeChecked();
  await expect(page.getByText(RENDER_OFF)).toBeVisible();
}

const NAV_KEYS = new Set(["GET /api/voice", "GET /api/week", "GET /api/features"]);
const keys = (calls: { key: string }[]) => calls.map((c) => c.key).filter((k) => !NAV_KEYS.has(k));
const lastBody = (calls: { key: string; body: unknown }[], key: string) =>
  [...calls].reverse().find((c) => c.key === key)?.body;

test.describe("load", () => {
  test("loads only the logo on mount; the switches come with the page", async ({ page }) => {
    const calls = await open(page, baseTable({ "GET /api/logo": PNG_LOGO }));
    const load = loadCalls.get(calls)!.map((c) => c.key);
    const count = (key: string) => load.filter((k) => k === key).length;
    expect(new Set(keys(load.map((key) => ({ key }))))).toEqual(new Set(["GET /api/logo"]));
    expect(count("GET /api/voice")).toBeGreaterThan(0);
    expect(count("GET /api/features")).toBe(count("GET /api/voice"));
    expect(keys(calls)).toEqual([]);
    await expectDefaultSwitches(page);
    const logo = await openSection(page, "Logo");
    await expect(logo.getByText("A PNG logo is in place.")).toBeVisible();
    await goTo(page, "Slides");
    await expect(page.getByLabel("Date")).toHaveValue(DATE);
    await expect(page.getByText("Prefilled from your selected carousel angle.")).toHaveCount(0);
  });

  test("saved switches are in the server-rendered page before the scripts run", async ({ page }) => {
    await mockApi(page, baseTable());
    const release = await holdHydration(page);
    await page.goto(URL_WITH_DATE, { waitUntil: "commit" });
    await expectDefaultSwitches(page);
    release();
    await ready(page);
    await expectDefaultSwitches(page);
    const logo = await openSection(page, "Logo");
    await expect(logo.getByText("No logo yet.")).toBeVisible();
  });

  test("saved switch changes stay in the controls and clear the render-off warning", async ({ page }) => {
    const calls = await open(page, baseTable({ "PATCH /api/features": SAVE_OK }));
    await saveSwitches(page, ["render", "icons", "logo"]);
    for (const key of ["render", "icons", "logo"] as const) await expect(toggle(page, key)).toBeChecked();
    await expect(page.getByText(RENDER_OFF)).toHaveCount(0);
    await expect(page.getByText("On and saved. Slides and images can be made.")).toBeVisible();
    await goTo(page, "Render");
    await expect(page.getByRole("note")).toHaveCount(0);
    expect(keys(calls)).toEqual(["PATCH /api/features"]);
  });

  test("prefills from query params and shows the prefill banner", async ({ page }) => {
    await open(page, baseTable(), URL_PREFILLED);
    await expect(stages(page).getByRole("listitem").filter({ hasText: "Slides" })).toHaveAttribute("aria-current", "step");
    await expect(page.getByRole("status").filter({ hasText: "Prefilled from your selected carousel angle." })).toBeVisible();
    await expect(page.getByLabel("Date")).toHaveValue("2026-12-01");
    await expect(page.getByLabel("Topic")).toHaveValue("AI ops");
    await expect(page.getByLabel("Angle title")).toHaveValue("Ops teams automate");
  });

  test("inputs and actions stay disabled until the logo status loads", async ({ page }) => {
    const hold = deferred();
    const calls = await mockApi(page, {
      ...baseTable(),
      "GET /api/logo": async (route: Route) => {
        await hold.gate;
        await route.fulfill({ json: NO_LOGO });
      },
    });
    await page.goto(URL_PREFILLED);
    await expect(page.getByLabel("Topic")).toHaveValue("AI ops");
    await expect(controls(page)).toHaveAttribute("aria-busy", "true");
    await expect(makeButton(page)).toBeDisabled();
    await expect(page.getByLabel("Date")).toBeDisabled();
    await expect(page.getByRole("button", { name: "Turn on rendering" })).toBeDisabled();
    await goTo(page, "Render");
    await expect(renderButton(page)).toBeDisabled();
    await goTo(page, "Look");
    await expect(toggle(page, "render")).toBeDisabled();
    await expect(page.getByRole("radio", { name: "Dark tech" })).toBeDisabled();
    await expect(page.getByRole("radio", { name: "Square" })).toBeDisabled();
    await expect(saveButton(page)).toBeDisabled();
    hold.release();
    await expect(saveButton(page)).toBeEnabled();
    await expect(toggle(page, "render")).toBeEnabled();
    await expect(toggle(page, "render")).not.toBeChecked();
    await expect(page.getByRole("radio", { name: "Dark tech" })).toBeEnabled();
    await goTo(page, "Render");
    await expect(renderButton(page)).toBeEnabled();
    await goTo(page, "Slides");
    await expect(makeButton(page)).toBeEnabled();
    await expect(page.getByLabel("Date")).toHaveValue("2026-12-01");
    expect(calls.some((c) => c.key === "POST /api/deck")).toBe(false);
  });

  test("an invalid date param falls back to today", async ({ page }) => {
    await open(page, baseTable(), "/carousel?date=not-a-date");
    const today = await page.evaluate(() => {
      const d = new Date();
      const p = (n: number) => String(n).padStart(2, "0");
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    });
    await goTo(page, "Slides");
    await expect(page.getByLabel("Date")).toHaveValue(today);
  });
});

test.describe("stages", () => {
  test("opens on the look, and each stage move puts focus on the new heading", async ({ page }) => {
    await open(page, baseTable());
    await expect(stages(page).getByRole("listitem").filter({ hasText: "Look" })).toHaveAttribute("aria-current", "step");
    await expect(page.getByRole("heading", { name: "Choose the look" })).toBeVisible();
    await page.getByRole("button", { name: "Continue to slides" }).click();
    await expect(page.getByRole("heading", { name: "Make the slides" })).toBeFocused();
    await expect(page.getByRole("heading", { name: "Choose the look" })).toHaveCount(0);
    await goTo(page, "Render");
    await expect(page.getByRole("heading", { name: "Render the images" })).toBeFocused();
    await goTo(page, "Look");
    await expect(page.getByRole("heading", { name: "Choose the look" })).toBeFocused();
  });

  test("radio groups use names the app shell does not", async ({ page }) => {
    await open(page, baseTable());
    const names = () => page.locator("main input[type=radio]").evaluateAll((els) => [...new Set(els.map((el) => (el as HTMLInputElement).name))]);
    expect(await names()).toEqual(["carousel-theme", "carousel-corner", "carousel-card", "carousel-padding"]);
    await goTo(page, "Slides");
    expect(await names()).toEqual(["carousel-channel"]);
  });
});

test.describe("switches and look", () => {
  test("saves every switch and style choice with the exact PATCH body", async ({ page }) => {
    const calls = await open(page, baseTable({ "PATCH /api/features": SAVE_OK }));
    await turnOn(page, ["render", "icons", "logo"]);
    await page.getByRole("radio", { name: "Warm paper" }).check();
    await pick(page, "Corners", "Very rounded");
    await pick(page, "Card style", "Outlined");
    await pick(page, "Padding", "Small");
    await saveButton(page).click();
    await expect(toasts(page).getByText(SAVED)).toBeVisible();
    expect(lastBody(calls, "PATCH /api/features")).toEqual({
      carousel_render: true,
      icons: true,
      logo: { enabled: true },
      theme: "warm-paper",
      styling: { corner: "very-rounded", card: "outlined", padding: "small" },
    });
  });

  test("shows Saving… while busy and disables other actions", async ({ page }) => {
    const { gate, release } = deferred();
    await open(page, baseTable({
      "PATCH /api/features": async () => {
        await gate;
        return { ok: true };
      },
    }));
    await saveButton(page).click();
    await expect(page.getByRole("button", { name: "Saving…" })).toBeDisabled();
    await expect(page.getByLabel("Logo file")).toBeDisabled();
    await goTo(page, "Render");
    await expect(renderButton(page)).toBeDisabled();
    await expect(exportButton(page)).toBeDisabled();
    await expect(page.getByLabel("Export format")).toBeDisabled();
    await goTo(page, "Look");
    release();
    await expect(saveButton(page)).toBeEnabled();
  });

  test("save failure shows the server error in the alert region", async ({ page }) => {
    await open(page, baseTable({
      "PATCH /api/features": (route: Route) => route.fulfill({ status: 400, json: { error: "Theme must be one of: x." } }),
    }));
    await saveButton(page).click();
    await expect(page.getByRole("alert").filter({ hasText: "Theme must be one of: x." })).toBeVisible();
    await expect(toasts(page).getByRole("listitem")).toHaveCount(0);
  });

  test("save failure shows the server error, then a generic error on retry", async ({ page }) => {
    let n = 0;
    const calls = await open(page, baseTable({
      "PATCH /api/features": (route: Route) =>
        route.fulfill({ status: 500, json: n++ === 0 ? { error: "Disk full." } : {} }),
    }));
    await saveButton(page).click();
    await expect(page.getByRole("alert").filter({ hasText: "Disk full." })).toBeVisible();
    await page.getByRole("button", { name: "Retry save" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Something went wrong." })).toBeVisible();
    expect(keys(calls)).toEqual(["PATCH /api/features", "PATCH /api/features"]);
  });

  test("network failure shows the app-unreachable message", async ({ page }) => {
    await open(page, baseTable({ "PATCH /api/features": (route: Route) => route.abort() }));
    await saveButton(page).click();
    await expect(page.getByRole("alert").filter({ hasText: "Could not reach the app. Is it still running?" })).toBeVisible();
  });

  test("turning rendering on from a later stage saves it with the same PATCH body", async ({ page }) => {
    const calls = await open(page, baseTable({ "PATCH /api/features": SAVE_OK }));
    await page.getByRole("radio", { name: "Dark tech" }).check();
    await goTo(page, "Render");
    await expect(page.getByRole("note")).toContainText("Rendering is off. Turn it on to make slide images.");
    await page.getByRole("button", { name: "Turn on rendering" }).click();
    await expect(toasts(page).getByText("Rendering is on. Saved your defaults.")).toBeVisible();
    await expect(page.getByRole("note")).toHaveCount(0);
    expect(lastBody(calls, "PATCH /api/features")).toEqual({
      carousel_render: true,
      icons: false,
      logo: { enabled: false },
      theme: "dark-tech",
      styling: { corner: "rounded", card: "flat", padding: "medium" },
    });
    await goTo(page, "Look");
    await expect(toggle(page, "render")).toBeChecked();
  });

  test("an unsaved rendering switch says so and offers to save it", async ({ page }) => {
    const calls = await open(page, baseTable({ "PATCH /api/features": SAVE_OK }));
    await turnOn(page, ["render"]);
    await expect(page.getByText("On, but not saved yet. Save your defaults to use it.")).toBeVisible();
    await goTo(page, "Slides");
    await expect(page.getByRole("note")).toContainText("Rendering is on but not saved yet. Save it to make slides.");
    await page.getByRole("button", { name: "Save the switch" }).click();
    await expect(toasts(page).getByText(SAVED)).toBeVisible();
    await expect(page.getByRole("note")).toHaveCount(0);
    expect(keys(calls)).toEqual(["PATCH /api/features"]);
  });
});

test.describe("make the slides", () => {
  test("submit is disabled until topic and angle are filled", async ({ page }) => {
    await open(page, baseTable());
    await goTo(page, "Slides");
    const submit = makeButton(page);
    await expect(submit).toBeDisabled();
    await page.getByLabel("Topic").fill("AI ops");
    await expect(submit).toBeDisabled();
    await page.getByLabel("Angle title").fill("   ");
    await expect(submit).toBeDisabled();
    await page.getByLabel("Angle title").fill("An angle");
    await expect(submit).toBeEnabled();
  });

  test("invalid colour override shows an error, marks the field and blocks submit", async ({ page }) => {
    await open(page, baseTable());
    const colours = await openSection(page, "Colour overrides");
    const bg = page.getByLabel("Background");
    await bg.fill("#12345");
    await expect(bg).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByRole("alert").filter({ hasText: HEX_HINT })).toBeVisible();
    await expect(colours.locator("summary")).toContainText("1 to fix");
    await fillDeckForm(page);
    await expect(makeButton(page)).toBeDisabled();
    await page.getByRole("button", { name: "Fix colour overrides" }).click();
    await expect(page.getByRole("heading", { name: "Choose the look" })).toBeFocused();
    await bg.fill("#123456");
    await expect(bg).not.toHaveAttribute("aria-invalid");
    await expect(page.getByText(HEX_HINT)).toHaveCount(0);
    await expect(colours.locator("summary")).toContainText("1 custom");
    await goTo(page, "Slides");
    await expect(makeButton(page)).toBeEnabled();
  });

  test("colour placeholders match the renderer palette in deck/themes.ts", async ({ page }) => {
    await open(page, baseTable());
    await openSection(page, "Colour overrides");
    await expect(page.getByLabel("Background")).toHaveAttribute("placeholder", "#ffffff");
    await page.getByRole("radio", { name: "Dark tech" }).check();
    await expect(page.getByLabel("Background")).toHaveAttribute("placeholder", "#0b1220");
    await expect(page.getByLabel("Muted text")).toHaveAttribute("placeholder", "#8a94a6");
  });

  test("posts the exact deck body, then lists the slides and the saved path", async ({ page }) => {
    const { gate, release } = deferred();
    const calls = await open(page, baseTable({
      "PATCH /api/features": SAVE_OK,
      "POST /api/deck": async () => {
        await gate;
        return DECK_OK;
      },
    }));
    await saveSwitches(page, ["icons", "logo"]);
    await page.getByRole("radio", { name: "Dark tech" }).check();
    await pick(page, "Corners", "Square");
    await openSection(page, "Colour overrides");
    await page.getByLabel("Accent").fill("#ff0000");
    await page.getByLabel("Text", { exact: true }).fill("#00ff00");
    await fillDeckForm(page);
    await pick(page, "Channel", "Instagram");
    await makeButton(page).click();
    await expect(page.getByRole("button", { name: "Making slides…" })).toBeDisabled();
    await expect(page.getByRole("status", { name: "Making the slides" })).toBeVisible();
    release();
    await expect(page.getByText("4 slides ready")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Your deck" })).toBeFocused();
    expect(lastBody(calls, "POST /api/deck")).toEqual({
      date: DATE,
      topic: "AI ops",
      angle: "Ops teams automate the wrong step",
      channel: "instagram",
      theme: "dark-tech",
      styling: { corner: "square", card: "flat", padding: "medium" },
      iconsOn: true,
      logoOn: true,
      colors: { text: "#00ff00", accent: "#ff0000" },
    });
    await expect(page.getByText(`content/daily/${DATE}/decks/linkedin-deck.json`)).toBeVisible();
    const list = page.getByRole("list", { name: "Slides in this deck" });
    await expect(list.getByRole("listitem")).toHaveCount(4);
    await expect(list.getByRole("button", { name: "Slide 1, cover: Ops teams automate the wrong step" })).toBeVisible();
    await expect(list.getByRole("button", { name: /^Slide 4, cta/ })).toBeVisible();
    await expect(preview(page).getByText("Generated deck")).toBeVisible();
  });

  test("selecting a slide and prev/next move the preview", async ({ page }) => {
    await open(page, baseTable({ "POST /api/deck": DECK_OK }));
    await fillDeckForm(page);
    await makeButton(page).click();
    await expect(preview(page).getByText("Slide 1 of 4")).toBeVisible();
    await expect(page.getByRole("button", { name: "Previous slide" })).toBeDisabled();
    const third = page.getByRole("button", { name: /^Slide 3, stat/ });
    await third.click();
    await expect(preview(page).getByText("Slide 3 of 4")).toBeVisible();
    await expect(preview(page).getByRole("heading", { name: "42%" })).toBeVisible();
    await expect(third).toHaveAttribute("aria-current", "true");
    await page.getByRole("button", { name: "Next slide" }).click();
    await expect(preview(page).getByText("Slide 4 of 4")).toBeVisible();
    await expect(page.getByRole("button", { name: "Next slide" })).toBeDisabled();
    await expect(third).not.toHaveAttribute("aria-current");
    await page.getByRole("button", { name: "Previous slide" }).click();
    await page.getByRole("button", { name: "Previous slide" }).click();
    await page.getByRole("button", { name: "Previous slide" }).click();
    await expect(preview(page).getByText("Slide 1 of 4")).toBeVisible();
  });

  test("skipped deck shows the rendering-off note and no slides", async ({ page }) => {
    await open(page, baseTable({ "POST /api/deck": { skipped: true } }));
    await fillDeckForm(page);
    await makeButton(page).click();
    await expect(page.getByRole("status").filter({ hasText: "Rendering is off, so no slides were made." })).toBeVisible();
    await expect(page.getByText("slides ready")).toHaveCount(0);
    await expect(page.getByText("No slides yet")).toBeVisible();
  });

  test("validation error with details is joined into the alert", async ({ page }) => {
    await open(page, baseTable({
      "POST /api/deck": { error: "The deck did not pass validation.", errors: ["Slide 2 title too long.", "Too many slides."] },
    }));
    await fillDeckForm(page);
    await makeButton(page).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "The deck did not pass validation. Slide 2 title too long. Too many slides." }),
    ).toBeVisible();
  });

  test("server error status shows its message and keeps the earlier slides", async ({ page }) => {
    let n = 0;
    await open(page, baseTable({
      "POST /api/deck": (route: Route) =>
        n++ === 0 ? route.fulfill({ json: DECK_OK }) : route.fulfill({ status: 400, json: { error: "Pick a date first." } }),
    }));
    await fillDeckForm(page);
    await makeButton(page).click();
    await expect(page.getByText("4 slides ready")).toBeVisible();
    await makeButton(page).click();
    await expect(page.getByRole("alert").filter({ hasText: "Pick a date first." })).toBeVisible();
    await expect(page.getByText("4 slides ready")).toBeVisible();
    await expect(preview(page).getByText("Generated deck")).toBeVisible();
  });

  test("a failed deck can be retried from the error", async ({ page }) => {
    let n = 0;
    const calls = await open(page, baseTable({
      "POST /api/deck": (route: Route) =>
        n++ === 0 ? route.fulfill({ status: 500, json: { error: "Could not make the slides." } }) : route.fulfill({ json: DECK_OK }),
    }));
    await fillDeckForm(page);
    await makeButton(page).click();
    await expect(page.getByRole("alert").filter({ hasText: "Could not make the slides." })).toBeVisible();
    await page.getByRole("button", { name: "Retry slides" }).click();
    await expect(page.getByText("4 slides ready")).toBeVisible();
    await expect(page.getByRole("alert").filter({ hasText: "Could not make the slides." })).toHaveCount(0);
    expect(keys(calls)).toEqual(["POST /api/deck", "POST /api/deck"]);
  });
});

test.describe("render images", () => {
  test("posts date and channel, then lists the saved files", async ({ page }) => {
    const { gate, release } = deferred();
    const calls = await open(page, baseTable({
      "POST /api/render": async () => {
        await gate;
        return RENDER_OK;
      },
    }));
    await goTo(page, "Slides");
    await pick(page, "Channel", "Facebook");
    await goTo(page, "Render");
    await expect(page.getByText(`Uses the deck saved for ${DATE} · Facebook.`)).toBeVisible();
    await renderButton(page).click();
    await expect(page.getByRole("button", { name: "Rendering…" })).toBeDisabled();
    await expect(page.getByRole("status", { name: "Rendering the slide images" })).toBeVisible();
    release();
    await expect(page.getByRole("heading", { name: "Rendered files" })).toBeFocused();
    const files = page.getByRole("list", { name: "Rendered file paths" });
    await expect(files.getByRole("listitem")).toHaveCount(RENDER_OK.files.length);
    for (const f of RENDER_OK.files) await expect(files.getByText(`content/${f}`)).toBeVisible();
    await expect(toasts(page).getByText("Rendered 3 files.")).toBeVisible();
    expect(lastBody(calls, "POST /api/render")).toEqual({ date: DATE, channel: "facebook" });
  });

  test("skipped render shows the rendering-off note", async ({ page }) => {
    await open(page, baseTable({ "POST /api/render": { skipped: true } }));
    await goTo(page, "Render");
    await renderButton(page).click();
    await expect(page.getByRole("status").filter({ hasText: "Rendering is off, so no images were made." })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Rendered files" })).toHaveCount(0);
  });

  test("render failure shows the error", async ({ page }) => {
    await open(page, baseTable({
      "POST /api/render": (route: Route) => route.fulfill({ status: 404, json: { error: "No deck saved for that date." } }),
    }));
    await goTo(page, "Render");
    await renderButton(page).click();
    await expect(page.getByRole("alert").filter({ hasText: "No deck saved for that date." })).toBeVisible();
    await expect(page.getByRole("button", { name: "Retry render" })).toBeVisible();
  });

  test("making slides never calls render on its own", async ({ page }) => {
    const calls = await open(page, baseTable({ "POST /api/deck": DECK_OK }));
    await fillDeckForm(page);
    await makeButton(page).click();
    await expect(page.getByText("4 slides ready")).toBeVisible();
    await page.getByRole("button", { name: "Continue to render" }).click();
    await expect(page.getByRole("heading", { name: "Render the images" })).toBeFocused();
    expect(keys(calls)).not.toContain("POST /api/render");
  });

  test("copies the folder of the rendered files", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page, baseTable({ "POST /api/render": RENDER_OK }));
    await goTo(page, "Render");
    await renderButton(page).click();
    await page.getByRole("button", { name: "Copy folder path" }).click();
    await expect(toasts(page).getByText("Copied the folder path.")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`content/daily/${DATE}/renders/linkedin`);
  });
});

test.describe("export deck", () => {
  test("ZIP export downloads a named file and confirms", async ({ page }) => {
    const calls = await open(page, baseTable({
      "POST /api/export/deck": (route: Route) =>
        route.fulfill({ status: 200, contentType: "application/zip", body: Buffer.from("PK\u0003\u0004zip") }),
    }));
    await goTo(page, "Render");
    const download = page.waitForEvent("download");
    await exportButton(page).click();
    expect((await download).suggestedFilename()).toBe(`${DATE}-linkedin-deck.zip`);
    await expect(toasts(page).getByText(`Downloaded ${DATE}-linkedin-deck.zip.`)).toBeVisible();
    expect(lastBody(calls, "POST /api/export/deck")).toEqual({ date: DATE, channel: "linkedin", format: "zip" });
  });

  test("JSON export shows the summary and omits format from the body", async ({ page }) => {
    const calls = await open(page, baseTable({ "POST /api/export/deck": EXPORT_JSON }));
    await goTo(page, "Render");
    await page.getByLabel("Export format").selectOption("json");
    await exportButton(page).click();
    await expect(toasts(page).getByText("Exported deck metadata (JSON).")).toBeVisible();
    const summary = page.getByRole("region", { name: "Deck export summary" });
    await expect(summary.getByRole("heading", { name: "Deck export summary" })).toBeFocused();
    await expect(summary.getByRole("term")).toHaveText(["Deck JSON", "PNG slides", "PDF", "Alt text file"]);
    await expect(summary.getByRole("definition")).toHaveText([
      `content/${EXPORT_JSON.deckPath}`,
      "2",
      `content/${EXPORT_JSON.pdf}`,
      "Generated from slides",
    ]);
    await expect(summary.getByText(EXPORT_JSON.altText)).toBeVisible();
    expect(lastBody(calls, "POST /api/export/deck")).toEqual({ date: DATE, channel: "linkedin" });
  });

  test("JSON export with no PDF shows None", async ({ page }) => {
    await open(page, baseTable({
      "POST /api/export/deck": { ...EXPORT_JSON, pdf: null, altPath: "daily/x/alt.txt", altText: "" },
    }));
    await goTo(page, "Render");
    await page.getByLabel("Export format").selectOption("json");
    await exportButton(page).click();
    const summary = page.getByRole("region", { name: "Deck export summary" });
    await expect(summary.getByRole("definition")).toHaveText([`content/${EXPORT_JSON.deckPath}`, "2", "None", "content/daily/x/alt.txt"]);
  });

  test("export failure shows the error once, next to the Export button", async ({ page }) => {
    await open(page, baseTable({
      "POST /api/export/deck": (route: Route) => route.fulfill({ status: 404, json: { error: "No deck to export." } }),
    }));
    await goTo(page, "Render");
    await exportButton(page).click();
    await expect(page.getByRole("alert").filter({ hasText: "No deck to export." })).toHaveCount(1);
    await expect(page.getByRole("region", { name: "Export the deck" }).getByRole("alert").filter({ hasText: "No deck to export." })).toBeVisible();
    await expect(page.getByRole("button", { name: "Retry export" })).toBeVisible();
  });

  test("export network failure shows the app-unreachable message", async ({ page }) => {
    await open(page, baseTable({ "POST /api/export/deck": (route: Route) => route.abort() }));
    await goTo(page, "Render");
    await exportButton(page).click();
    await expect(page.getByRole("alert").filter({ hasText: "Could not reach the app. Is it still running?" })).toHaveCount(1);
  });

  test("export is disabled when the date is cleared", async ({ page }) => {
    await open(page, baseTable());
    await goTo(page, "Slides");
    await page.getByLabel("Date").fill("");
    await goTo(page, "Render");
    await expect(exportButton(page)).toBeDisabled();
    await expect(page.getByText("Pick a date in the Slides stage to export a deck.")).toBeVisible();
  });
});

test.describe("icon finder", () => {
  test("searches with the query, lists names, and picking one fills the search", async ({ page }) => {
    const calls = await open(page, baseTable({ "GET /api/icons": { names: ["users", "user-check", "user-plus"] } }));
    await openSection(page, "Icons");
    await page.getByLabel("Search icons").fill("user ops");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(page.getByRole("button", { name: "user-check" })).toBeVisible();
    await expect(page.getByRole("list", { name: "Matching icon names" }).getByRole("listitem")).toHaveCount(3);
    const req = calls.filter((c) => c.key === "GET /api/icons");
    expect(req).toHaveLength(1);
    await page.getByRole("button", { name: "user-plus" }).click();
    await expect(page.getByLabel("Search icons")).toHaveValue("user-plus");
  });

  test("sends the query URL-encoded", async ({ page }) => {
    const urls: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/api/icons")) urls.push(new URL(r.url()).search);
    });
    await open(page, baseTable({ "GET /api/icons": { names: [] } }));
    await openSection(page, "Icons");
    await page.getByLabel("Search icons").fill("bar chart&x");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "No icons match that search." })).toBeVisible();
    expect(urls).toEqual(["?q=bar%20chart%26x"]);
  });

  test("search error shows the message", async ({ page }) => {
    await open(page, baseTable({
      "GET /api/icons": (route: Route) => route.fulfill({ status: 400, json: { error: "The search text is too long." } }),
    }));
    await openSection(page, "Icons");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: "The search text is too long." })).toBeVisible();
    await expect(page.getByRole("button", { name: "Retry search" })).toBeVisible();
  });
});

test.describe("logo", () => {
  const png = { name: "logo.png", mimeType: "image/png", buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47]) };

  test("accepted upload shows the message and refreshes logo status", async ({ page }) => {
    let uploaded = false;
    const calls = await open(page, {
      "GET /api/features": featureRows(),
      "GET /api/logo": () => (uploaded ? PNG_LOGO : NO_LOGO),
      "POST /api/logo": () => {
        uploaded = true;
        return { ok: true, message: LOGO_MESSAGES.saved };
      },
    });
    const logo = await openSection(page, "Logo");
    await expect(logo.getByText("No logo yet.")).toBeVisible();
    await expect(logo.locator("summary")).toContainText("Off · no file");
    await page.getByLabel("Logo file").setInputFiles(png);
    await expect(toasts(page).getByText(LOGO_MESSAGES.saved)).toBeVisible();
    await expect(logo.getByText("A PNG logo is in place.")).toBeVisible();
    await expect(logo.locator("summary")).toContainText("Off · PNG file");
    expect(keys(calls)).toEqual(["POST /api/logo", "GET /api/logo"]);
    const body = String(lastBody(calls, "POST /api/logo"));
    expect(body).toContain('name="file"; filename="logo.png"');
  });

  for (const [label, status, message] of [
    ["wrong type", 400, LOGO_MESSAGES.type],
    ["too big", 413, LOGO_MESSAGES.size],
    ["too narrow", 400, LOGO_MESSAGES.width],
    ["unreadable PNG", 400, LOGO_MESSAGES.unreadable],
    ["no file", 400, "Choose a PNG or SVG file first."],
    ["save failure", 500, "Could not save the logo."],
  ] as const) {
    test(`rejected upload (${label}) shows its message and does not refresh status`, async ({ page }) => {
      const calls = await open(page, baseTable({
        "POST /api/logo": (route: Route) => route.fulfill({ status, json: { error: message } }),
      }));
      const logo = await openSection(page, "Logo");
      await page.getByLabel("Logo file").setInputFiles(png);
      await expect(logo.getByRole("alert").filter({ hasText: message })).toBeVisible();
      await expect(page.getByLabel("Logo file")).toHaveAttribute("aria-invalid", "true");
      await expect(logo.getByText("No logo yet.")).toBeVisible();
      expect(keys(calls)).toEqual(["POST /api/logo"]);
    });
  }

  test("logo switch shows the logo badge in the preview", async ({ page }) => {
    await open(page, baseTable({ "GET /api/logo": PNG_LOGO }));
    await expect(preview(page).getByText("PNG Logo")).toHaveCount(0);
    await turnOn(page, ["logo"]);
    await expect(preview(page).getByText("PNG Logo")).toBeVisible();
  });
});

test.describe("live preview", () => {
  test("sample preview tracks angle, topic, channel and style tokens", async ({ page }) => {
    await open(page, baseTable());
    await expect(preview(page).getByText("Sample preview")).toBeVisible();
    await expect(preview(page).getByRole("heading", { name: "Why repeatable systems beat bursts of inspiration" })).toBeVisible();
    await expect(preview(page).getByText("Slide 1 of 3")).toBeVisible();
    await goTo(page, "Slides");
    await page.getByLabel("Angle title").fill("My angle");
    await page.getByLabel("Topic").fill("My topic");
    await expect(preview(page).getByRole("heading", { name: "My angle" })).toBeVisible();
    await expect(preview(page).getByText("Topic: My topic")).toBeVisible();
    await pick(page, "Channel", "Instagram");
    await page.getByRole("button", { name: "Next slide" }).click();
    await page.getByRole("button", { name: "Next slide" }).click();
    await expect(preview(page).getByText("Formatted for Instagram 4:5 portrait export.")).toBeVisible();

    await goTo(page, "Look");
    await page.getByRole("radio", { name: "Warm paper" }).check();
    await pick(page, "Corners", "Very rounded");
    await pick(page, "Card style", "Shadow");
    await pick(page, "Padding", "Large");
    await expect(preview(page).getByRole("term")).toHaveText(["Theme", "Corners", "Card", "Padding"]);
    await expect(preview(page).getByRole("definition")).toHaveText(["Warm paper", "Very rounded", "Shadow", "Large"]);
  });

  test("the preview is the first thing in the page and keeps its 4:5 shape", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await open(page, baseTable());
    const slide = preview(page).getByRole("heading", { level: 3 }).locator("xpath=ancestor::div[contains(@class,'aspect-4/5')]");
    const box = (await slide.boundingBox())!;
    expect(box.width / box.height).toBeCloseTo(0.8, 1);
    const previewTop = (await preview(page).boundingBox())!.y;
    const controlsTop = (await controls(page).boundingBox())!.y;
    expect(previewTop).toBeLessThan(controlsTop);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(async () => (await preview(page).boundingBox())!.x < (await controls(page).boundingBox())!.x).toBe(true);
    await expect(preview(page)).toHaveCSS("position", "sticky");
  });
});
