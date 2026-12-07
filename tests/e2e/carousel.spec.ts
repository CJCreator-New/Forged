import { expect, test, type Page, type Route } from "@playwright/test";
import { holdHydration, mockApi, type ApiTable } from "./helpers";
import { DATE, DECK_OK, EXPORT_JSON, LOGO_MESSAGES, NO_LOGO, PNG_LOGO, RENDER_OK, featureRows } from "./mocks/carousel";

const URL_WITH_DATE = `/carousel?date=${DATE}`;
const SAVED = "Saved. If a switch looks unchanged on the next step, reload the page.";
const SAVE_OK = { ok: true, message: "Saved." };

function baseTable(extra: ApiTable = {}): ApiTable {
  return { "GET /api/features": featureRows(), "GET /api/logo": NO_LOGO, ...extra };
}

type Calls = Awaited<ReturnType<typeof mockApi>>;
const loadCalls = new WeakMap<Calls, Calls>();

async function open(page: Page, table: ApiTable, url = URL_WITH_DATE): Promise<Calls> {
  const all = await mockApi(page, table);
  await page.goto(url);
  await expect(page.getByRole("button", { name: "Save these choices" })).toBeEnabled({ timeout: 20_000 });
  await page.waitForLoadState("networkidle");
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

async function fillDeckForm(page: Page) {
  await page.getByLabel("Topic").fill("AI ops");
  await page.getByLabel("Angle title").fill("Ops teams automate the wrong step");
}

async function saveSwitches(page: Page, checks: string[]) {
  for (const name of checks) await page.getByRole("checkbox", { name }).check();
  await page.getByRole("button", { name: "Save these choices" }).click();
  await expect(page.getByText(SAVED)).toBeVisible();
}

async function expectDefaultSwitches(page: Page) {
  await expect(page.getByRole("checkbox", { name: "Carousel rendering on" })).not.toBeChecked();
  await expect(page.getByRole("checkbox", { name: "Icons on" })).not.toBeChecked();
  await expect(page.getByRole("checkbox", { name: "Logo on" })).not.toBeChecked();
  await expect(page.getByRole("radio", { name: "Clean light" })).toBeChecked();
  await expect(page.getByRole("radio", { name: "Rounded", exact: true })).toBeChecked();
  await expect(page.getByRole("radio", { name: "Flat" })).toBeChecked();
  await expect(page.getByRole("radio", { name: "Medium" })).toBeChecked();
  await expect(page.getByText("Rendering is off. Turn it on to make slide images.")).toBeVisible();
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
    expect(count("GET /api/features")).toBe(count("GET /api/voice"));
    expect(keys(calls)).toEqual([]);
    await expectDefaultSwitches(page);
    await expect(page.getByText("A PNG logo is in place.")).toBeVisible();
    await expect(page.getByLabel("Date")).toHaveValue(DATE);
    await expect(page.getByText("Prefilled from your selected carousel angle.")).toHaveCount(0);
  });

  test("saved switches are in the server-rendered page before the scripts run", async ({ page }) => {
    await mockApi(page, baseTable());
    const release = await holdHydration(page);
    await page.goto(URL_WITH_DATE, { waitUntil: "commit" });
    await expectDefaultSwitches(page);
    release();
    await expect(page.getByRole("button", { name: "Save these choices" })).toBeEnabled({ timeout: 20_000 });
    await page.waitForLoadState("networkidle");
    await expectDefaultSwitches(page);
    await expect(page.getByText("No logo yet.")).toBeVisible();
  });

  test("saved switch changes stay in the controls and clear the render-off warning", async ({ page }) => {
    const calls = await open(page, baseTable({ "PATCH /api/features": SAVE_OK }));
    await saveSwitches(page, ["Carousel rendering on", "Icons on", "Logo on"]);
    await expect(page.getByRole("checkbox", { name: "Carousel rendering on" })).toBeChecked();
    await expect(page.getByRole("checkbox", { name: "Icons on" })).toBeChecked();
    await expect(page.getByRole("checkbox", { name: "Logo on" })).toBeChecked();
    await expect(page.getByText("Rendering is off. Turn it on to make slide images.")).toHaveCount(0);
    expect(keys(calls)).toEqual(["PATCH /api/features"]);
  });

  test("prefills from query params and shows the prefill banner", async ({ page }) => {
    await open(
      page,
      baseTable(),
      `/carousel?date=2026-12-01&topic=AI%20ops&angle=Ops%20teams%20automate&format=carousel`,
    );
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
    await page.goto(`/carousel?date=2026-12-01&topic=AI%20ops&angle=Ops%20teams%20automate&format=carousel`);
    await expect(page.getByLabel("Topic")).toHaveValue("AI ops");
    await expect(page.getByRole("button", { name: "Make the slides" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Render images" })).toBeDisabled();
    await expect(page.getByLabel("Date")).toBeDisabled();
    await expect(page.getByRole("checkbox", { name: "Carousel rendering on" })).toBeDisabled();
    await expect(page.getByRole("radio", { name: "Dark tech" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Save these choices" })).toBeDisabled();
    hold.release();
    await expect(page.getByRole("button", { name: "Make the slides" })).toBeEnabled();
    await expect(page.getByRole("button", { name: "Render images" })).toBeEnabled();
    await expect(page.getByLabel("Date")).toHaveValue("2026-12-01");
    await expect(page.getByRole("checkbox", { name: "Carousel rendering on" })).toBeEnabled();
    await expect(page.getByRole("checkbox", { name: "Carousel rendering on" })).not.toBeChecked();
    await expect(page.getByRole("radio", { name: "Dark tech" })).toBeEnabled();
    expect(calls.some((c) => c.key === "POST /api/deck")).toBe(false);
  });

  test("an invalid date param falls back to today", async ({ page }) => {
    await open(page, baseTable(), "/carousel?date=not-a-date");
    const today = await page.evaluate(() => {
      const d = new Date();
      const p = (n: number) => String(n).padStart(2, "0");
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    });
    await expect(page.getByLabel("Date")).toHaveValue(today);
  });
});

test.describe("switches and look", () => {
  test("saves every switch and style choice with the exact PATCH body", async ({ page }) => {
    const calls = await open(page, baseTable({ "PATCH /api/features": SAVE_OK }));
    await page.getByRole("checkbox", { name: "Carousel rendering on" }).check();
    await page.getByRole("checkbox", { name: "Icons on" }).check();
    await page.getByRole("checkbox", { name: "Logo on" }).check();
    await page.getByRole("radio", { name: "Warm paper" }).check();
    await page.getByRole("radio", { name: "Very rounded" }).check();
    await page.getByRole("radio", { name: "Outlined" }).check();
    await page.getByRole("radio", { name: "Small" }).check();
    await page.getByRole("button", { name: "Save these choices" }).click();
    await expect(page.getByText(SAVED)).toBeVisible();
    expect(lastBody(calls, "PATCH /api/features")).toEqual({
      carousel_render: true,
      icons: true,
      logo: { enabled: true },
      theme: "warm-paper",
      styling: { corner: "very-rounded", card: "outlined", padding: "small" },
    });
  });

  test("shows Saving... while busy and disables other actions", async ({ page }) => {
    const { gate, release } = deferred();
    await open(page, baseTable({
      "PATCH /api/features": async () => {
        await gate;
        return { ok: true };
      },
    }));
    await page.getByRole("button", { name: "Save these choices" }).click();
    await expect(page.getByRole("button", { name: "Saving..." })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Render images" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Export Deck" })).toBeDisabled();
    await expect(page.getByLabel("Export format")).toBeDisabled();
    await expect(page.getByLabel("Choose a PNG or SVG file (up to 2 MB)")).toBeDisabled();
    release();
    await expect(page.getByRole("button", { name: "Save these choices" })).toBeEnabled();
  });

  test("save failure shows the server error in the alert region", async ({ page }) => {
    await open(page, baseTable({
      "PATCH /api/features": (route: Route) => route.fulfill({ status: 400, json: { error: "Theme must be one of: x." } }),
    }));
    await page.getByRole("button", { name: "Save these choices" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Theme must be one of: x." })).toBeVisible();
  });

  test("save failure shows the server error, then a generic error", async ({ page }) => {
    let n = 0;
    await open(page, baseTable({
      "PATCH /api/features": (route: Route) =>
        route.fulfill({ status: 500, json: n++ === 0 ? { error: "Disk full." } : {} }),
    }));
    await page.getByRole("button", { name: "Save these choices" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Disk full." })).toBeVisible();
    await page.getByRole("button", { name: "Save these choices" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Something went wrong." })).toBeVisible();
  });

  test("network failure shows the app-unreachable message", async ({ page }) => {
    await open(page, baseTable({ "PATCH /api/features": (route: Route) => route.abort() }));
    await page.getByRole("button", { name: "Save these choices" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Could not reach the app. Is it still running?" })).toBeVisible();
  });
});

test.describe("make the slides", () => {
  test("submit is disabled until topic and angle are filled", async ({ page }) => {
    await open(page, baseTable());
    const submit = page.getByRole("button", { name: "Make the slides" });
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
    await fillDeckForm(page);
    const bg = page.getByLabel("Background");
    await bg.fill("#12345");
    await expect(bg).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByText("Use six characters after the #, like #1a2b3c.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Make the slides" })).toBeDisabled();
    await bg.fill("#123456");
    await expect(bg).toHaveAttribute("aria-invalid", "false");
    await expect(page.getByText("Use six characters after the #, like #1a2b3c.")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Make the slides" })).toBeEnabled();
  });

  test("colour placeholders match the renderer palette in deck/themes.ts", async ({ page }) => {
    await open(page, baseTable());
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
    await saveSwitches(page, ["Icons on", "Logo on"]);
    await fillDeckForm(page);
    await page.getByRole("radio", { name: "Instagram" }).check();
    await page.getByRole("radio", { name: "Dark tech" }).check();
    await page.getByRole("radio", { name: "Square" }).check();
    await page.getByLabel("Accent").fill("#ff0000");
    await page.getByLabel("Text", { exact: true }).fill("#00ff00");
    await page.getByRole("button", { name: "Make the slides" }).click();
    await expect(page.getByRole("button", { name: "Making slides..." })).toBeDisabled();
    release();
    await expect(page.getByText("4 slides ready")).toBeVisible();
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
    const list = page.getByRole("list").filter({ hasText: "Slide 1 (cover)" });
    await expect(list.getByRole("listitem")).toHaveCount(4);
    await expect(list.getByText("Slide 4 (cta)")).toBeVisible();
    await expect(page.getByText("Generated deck")).toBeVisible();
  });

  test("selecting a slide and prev/next move the preview", async ({ page }) => {
    await open(page, baseTable({ "POST /api/deck": DECK_OK }));
    await fillDeckForm(page);
    await page.getByRole("button", { name: "Make the slides" }).click();
    const preview = page.getByRole("complementary", { name: "Live 4:5 slide preview" });
    await expect(preview.getByText("Slide 1 of 4")).toBeVisible();
    await expect(page.getByRole("button", { name: "Previous slide" })).toBeDisabled();
    await page.getByRole("button", { name: /Slide 3 \(stat\)/ }).click();
    await expect(preview.getByText("Slide 3 of 4")).toBeVisible();
    await expect(preview.getByRole("heading", { name: "42%" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Slide 3 \(stat\)/ })).toContainText("Previewing");
    await page.getByRole("button", { name: "Next slide" }).click();
    await expect(preview.getByText("Slide 4 of 4")).toBeVisible();
    await expect(page.getByRole("button", { name: "Next slide" })).toBeDisabled();
    await page.getByRole("button", { name: "Previous slide" }).click();
    await page.getByRole("button", { name: "Previous slide" }).click();
    await page.getByRole("button", { name: "Previous slide" }).click();
    await expect(preview.getByText("Slide 1 of 4")).toBeVisible();
  });

  test("skipped deck shows the rendering-off note and no slides", async ({ page }) => {
    await open(page, baseTable({ "POST /api/deck": { skipped: true } }));
    await fillDeckForm(page);
    await page.getByRole("button", { name: "Make the slides" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Rendering is off. Turn it on to make slides." })).toBeVisible();
    await expect(page.getByText("slides ready")).toHaveCount(0);
  });

  test("validation error with details is joined into the alert", async ({ page }) => {
    await open(page, baseTable({
      "POST /api/deck": { error: "The deck did not pass validation.", errors: ["Slide 2 title too long.", "Too many slides."] },
    }));
    await fillDeckForm(page);
    await page.getByRole("button", { name: "Make the slides" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "The deck did not pass validation. Slide 2 title too long. Too many slides." }),
    ).toBeVisible();
  });

  test("server error status shows its message and clears earlier slides", async ({ page }) => {
    let n = 0;
    await open(page, baseTable({
      "POST /api/deck": (route: Route) =>
        n++ === 0 ? route.fulfill({ json: DECK_OK }) : route.fulfill({ status: 400, json: { error: "Pick a date first." } }),
    }));
    await fillDeckForm(page);
    await page.getByRole("button", { name: "Make the slides" }).click();
    await expect(page.getByText("4 slides ready")).toBeVisible();
    await page.getByRole("button", { name: "Make the slides" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Pick a date first." })).toBeVisible();
    await expect(page.getByText("4 slides ready")).toHaveCount(0);
    await expect(page.getByText("Sample preview")).toBeVisible();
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
    await page.getByRole("radio", { name: "Facebook" }).check();
    await page.getByRole("button", { name: "Render images" }).click();
    await expect(page.getByRole("button", { name: "Rendering..." })).toBeDisabled();
    release();
    for (const f of RENDER_OK.files) await expect(page.getByText(`content/${f}`)).toBeVisible();
    expect(lastBody(calls, "POST /api/render")).toEqual({ date: DATE, channel: "facebook" });
  });

  test("skipped render shows the rendering-off note", async ({ page }) => {
    await open(page, baseTable({ "POST /api/render": { skipped: true } }));
    await page.getByRole("button", { name: "Render images" }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "Rendering is off. Turn it on to make slide images." }),
    ).toBeVisible();
  });

  test("render failure shows the error", async ({ page }) => {
    await open(page, baseTable({
      "POST /api/render": (route: Route) => route.fulfill({ status: 404, json: { error: "No deck saved for that date." } }),
    }));
    await page.getByRole("button", { name: "Render images" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "No deck saved for that date." })).toBeVisible();
  });

  test("making slides never calls render on its own", async ({ page }) => {
    const calls = await open(page, baseTable({ "POST /api/deck": DECK_OK }));
    await fillDeckForm(page);
    await page.getByRole("button", { name: "Make the slides" }).click();
    await expect(page.getByText("4 slides ready")).toBeVisible();
    expect(keys(calls)).not.toContain("POST /api/render");
  });
});

test.describe("export deck", () => {
  test("ZIP export downloads a named file and confirms", async ({ page }) => {
    const calls = await open(page, baseTable({
      "POST /api/export/deck": (route: Route) =>
        route.fulfill({ status: 200, contentType: "application/zip", body: Buffer.from("PK\u0003\u0004zip") }),
    }));
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export Deck" }).click();
    expect((await download).suggestedFilename()).toBe(`${DATE}-linkedin-deck.zip`);
    await expect(page.getByText(`Downloaded ${DATE}-linkedin-deck.zip.`)).toBeVisible();
    expect(lastBody(calls, "POST /api/export/deck")).toEqual({ date: DATE, channel: "linkedin", format: "zip" });
  });

  test("JSON export shows the summary and omits format from the body", async ({ page }) => {
    const calls = await open(page, baseTable({ "POST /api/export/deck": EXPORT_JSON }));
    await page.getByLabel("Export format").selectOption("json");
    await page.getByRole("button", { name: "Export Deck" }).click();
    await expect(page.getByText("Exported deck metadata (JSON).")).toBeVisible();
    await expect(page.getByText("Deck export summary")).toBeVisible();
    await expect(page.getByText(`Deck JSON: content/${EXPORT_JSON.deckPath}`)).toBeVisible();
    await expect(page.getByText("PNG slides: 2")).toBeVisible();
    await expect(page.getByText(`PDF: content/${EXPORT_JSON.pdf}`)).toBeVisible();
    await expect(page.getByText("Alt text file: Generated from slides")).toBeVisible();
    await expect(page.getByText(EXPORT_JSON.altText)).toBeVisible();
    expect(lastBody(calls, "POST /api/export/deck")).toEqual({ date: DATE, channel: "linkedin" });
  });

  test("JSON export with no PDF shows None", async ({ page }) => {
    await open(page, baseTable({
      "POST /api/export/deck": { ...EXPORT_JSON, pdf: null, altPath: "daily/x/alt.txt", altText: "" },
    }));
    await page.getByLabel("Export format").selectOption("json");
    await page.getByRole("button", { name: "Export Deck" }).click();
    await expect(page.getByText("PDF: None")).toBeVisible();
    await expect(page.getByText("Alt text file: content/daily/x/alt.txt")).toBeVisible();
  });

  test("export failure shows the error once, next to the Export button", async ({ page }) => {
    await open(page, baseTable({
      "POST /api/export/deck": (route: Route) => route.fulfill({ status: 404, json: { error: "No deck to export." } }),
    }));
    await page.getByRole("button", { name: "Export Deck" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "No deck to export." })).toHaveCount(1);
  });

  test("export network failure shows the app-unreachable message", async ({ page }) => {
    await open(page, baseTable({ "POST /api/export/deck": (route: Route) => route.abort() }));
    await page.getByRole("button", { name: "Export Deck" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Could not reach the app. Is it still running?" })).toHaveCount(1);
  });

  test("export is disabled when the date is cleared", async ({ page }) => {
    await open(page, baseTable());
    await page.getByLabel("Date").fill("");
    await expect(page.getByRole("button", { name: "Export Deck" })).toBeDisabled();
  });
});

test.describe("icon finder", () => {
  test("searches with the query, lists names, and picking one fills the search", async ({ page }) => {
    const calls = await open(page, baseTable({ "GET /api/icons": { names: ["users", "user-check", "user-plus"] } }));
    await page.getByLabel("Search icons").fill("user ops");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(page.getByRole("button", { name: "user-check" })).toBeVisible();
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
    await page.getByLabel("Search icons").fill("bar chart&x");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(page.getByText("No icons match that search.")).toBeVisible();
    expect(urls).toEqual(["?q=bar%20chart%26x"]);
  });

  test("search error shows the message", async ({ page }) => {
    await open(page, baseTable({
      "GET /api/icons": (route: Route) => route.fulfill({ status: 400, json: { error: "The search text is too long." } }),
    }));
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(page.getByText("The search text is too long.")).toBeVisible();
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
    await expect(page.getByText("No logo yet.")).toBeVisible();
    await page.getByLabel("Choose a PNG or SVG file (up to 2 MB)").setInputFiles(png);
    await expect(page.getByText(LOGO_MESSAGES.saved)).toBeVisible();
    await expect(page.getByText("A PNG logo is in place.")).toBeVisible();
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
      await page.getByLabel("Choose a PNG or SVG file (up to 2 MB)").setInputFiles(png);
      await expect(page.getByText(message)).toBeVisible();
      await expect(page.getByText("No logo yet.")).toBeVisible();
      expect(keys(calls)).toEqual(["POST /api/logo"]);
    });
  }

  test("logo switch shows the logo badge in the preview", async ({ page }) => {
    await open(page, baseTable({ "GET /api/logo": PNG_LOGO }));
    const preview = page.getByRole("complementary", { name: "Live 4:5 slide preview" });
    await expect(preview.getByText("PNG Logo")).toHaveCount(0);
    await page.getByRole("checkbox", { name: "Logo on" }).check();
    await expect(preview.getByText("PNG Logo")).toBeVisible();
  });
});

test.describe("live preview", () => {
  test("sample preview tracks angle, topic, channel and style tokens", async ({ page }) => {
    await open(page, baseTable());
    const preview = page.getByRole("complementary", { name: "Live 4:5 slide preview" });
    await expect(preview.getByText("Sample preview")).toBeVisible();
    await expect(preview.getByRole("heading", { name: "Why repeatable systems beat bursts of inspiration" })).toBeVisible();
    await expect(preview.getByText("Slide 1 of 3")).toBeVisible();
    await page.getByLabel("Angle title").fill("My angle");
    await page.getByLabel("Topic").fill("My topic");
    await expect(preview.getByRole("heading", { name: "My angle" })).toBeVisible();
    await expect(preview.getByText("Topic: My topic")).toBeVisible();
    await page.getByRole("radio", { name: "Instagram" }).check();
    await page.getByRole("button", { name: "Next slide" }).click();
    await page.getByRole("button", { name: "Next slide" }).click();
    await expect(preview.getByText("Formatted for Instagram 4:5 portrait export.")).toBeVisible();

    await page.getByRole("radio", { name: "Warm paper" }).check();
    await page.getByRole("radio", { name: "Very rounded" }).check();
    await page.getByRole("radio", { name: "Shadow" }).check();
    await page.getByRole("radio", { name: "Large" }).check();
    const tokens = preview.getByRole("definition");
    await expect(tokens).toHaveText(["warm-paper", "very-rounded", "shadow", "large"]);
  });
});
