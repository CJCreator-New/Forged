import { expect, test, type Locator, type Page, type Route } from "@playwright/test";
import { mockApi, type ApiTable } from "./helpers";
import {
  ANGLES,
  DATE,
  DRAFT_RESULTS,
  IDEAS_OK,
  PERF_ACTIVE,
  PICK_OK,
  SLUG,
  TOPIC,
  VARIANTS_OK,
  baseTable,
  featureRows,
} from "./mocks/daily";

function gate(json: unknown, status = 200) {
  let release!: () => void;
  const opened = new Promise<void>((r) => (release = r));
  const handler = async (route: Route) => {
    await opened;
    await route.fulfill({ status, json });
  };
  return { handler, release };
}

const fail = (status: number, json: unknown) => async (route: Route) => {
  await route.fulfill({ status, json });
};

const main = (page: Page) => page.getByRole("main");
const alert = (page: Page) => main(page).getByRole("alert").first();

async function open(page: Page, table: ApiTable = {}) {
  const calls = await mockApi(page, baseTable(table));
  await page.goto("/daily");
  await expect(main(page).getByRole("switch", { name: "Trend mode" })).toBeEnabled();
  return calls;
}

async function getAngles(page: Page) {
  await main(page).getByLabel("What do you want to post about?").fill(TOPIC);
  await main(page).getByRole("button", { name: "Get angles" }).click();
  await expect(main(page).getByRole("heading", { name: "Step 2. Pick an angle" })).toBeVisible();
}

async function toDrafts(page: Page) {
  await getAngles(page);
  await main(page).getByRole("button", { name: "Draft this angle" }).click();
  await expect(main(page).getByRole("heading", { name: "Step 3. Your drafts" })).toBeVisible();
}

function card(page: Page, platform: "LinkedIn" | "Instagram" | "Facebook"): Locator {
  return main(page)
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { level: 3, name: platform, exact: true }) });
}

const bodies = (calls: { key: string; body: unknown }[], key: string) =>
  calls.filter((c) => c.key === key).map((c) => c.body);

test.describe("daily: topic and workspace switches", () => {
  test("initial state: hydrated switches, disabled submit, pipeline steps locked", async ({ page }) => {
    await open(page);
    const m = main(page);
    await expect(m.getByRole("switch", { name: "Trend mode" })).toHaveAttribute("aria-checked", "false");
    await expect(m.getByRole("switch", { name: "Humanise" })).toHaveAttribute("aria-checked", "true");
    await expect(m.getByLabel("Length", { exact: true })).toHaveValue("medium");
    await expect(m.getByText("Trend mode off — angles come from your topic only")).toBeVisible();
    await expect(m.getByRole("button", { name: "Get angles" })).toBeDisabled();
    await expect(m.getByText("0 of 300 characters")).toBeVisible();
    const pipeline = m.getByRole("navigation", { name: "Daily pipeline" });
    await expect(pipeline.getByRole("button", { name: "1. Topic" })).toHaveAttribute("aria-current", "step");
    await expect(pipeline.getByRole("button", { name: "2. Pick Angle" })).toBeDisabled();
    await expect(pipeline.getByRole("button", { name: "3. 3-Channel Drafts" })).toBeDisabled();
    await expect(m.getByRole("heading", { name: "What's Working" })).toHaveCount(0);

    await m.getByLabel("What do you want to post about?").fill("  ");
    await expect(m.getByRole("button", { name: "Get angles" })).toBeDisabled();
    await m.getByLabel("What do you want to post about?").fill("abc");
    await expect(m.getByText("3 of 300 characters")).toBeVisible();
    await expect(m.getByRole("button", { name: "Get angles" })).toBeEnabled();
  });

  test("length default comes from features; topic prefilled from ?topic=", async ({ page }) => {
    await mockApi(page, baseTable({ "GET /api/features": featureRows({ length: "long", trend_mode: true }) }));
    await page.goto(`/daily?topic=${encodeURIComponent("Prefilled topic")}`);
    const m = main(page);
    await expect(m.getByLabel("What do you want to post about?")).toHaveValue("Prefilled topic");
    await expect(m.getByLabel("Length", { exact: true })).toHaveValue("long");
    await expect(m.getByRole("switch", { name: "Trend mode" })).toHaveAttribute("aria-checked", "true");
    await expect(m.getByText("Trend mode off — angles come from your topic only")).toHaveCount(0);
  });

  test("the length control stays disabled until the saved length loads", async ({ page }) => {
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    const calls = await mockApi(
      page,
      baseTable({
        "GET /api/features": async (route: Route) => {
          await held;
          await route.fulfill({ json: featureRows({ length: "long" }) });
        },
      }),
    );
    await page.goto("/daily");
    const length = main(page).getByLabel("Length", { exact: true });
    await expect(length).toBeVisible();
    await expect(length).toBeDisabled();
    release();
    await expect(length).toBeEnabled();
    await expect(length).toHaveValue("long");
    expect(calls.some((c) => c.key === "PATCH /api/features")).toBe(false);
  });

  test("trend, humanise and length controls PATCH /api/features", async ({ page }) => {
    const calls = await open(page, { "PATCH /api/features": { ok: true, message: "Saved." } });
    const m = main(page);
    await m.getByRole("switch", { name: "Trend mode" }).click();
    await expect(m.getByRole("switch", { name: "Trend mode" })).toHaveAttribute("aria-checked", "true");
    await expect(m.getByRole("switch", { name: "Trend mode" })).toBeEnabled();
    await m.getByRole("switch", { name: "Humanise" }).click();
    await expect(m.getByRole("switch", { name: "Humanise" })).toHaveAttribute("aria-checked", "false");
    await expect(m.getByRole("switch", { name: "Humanise" })).toBeEnabled();
    await m.getByLabel("Length", { exact: true }).selectOption("short");
    await expect(m.getByLabel("Length", { exact: true })).toBeEnabled();
    expect(bodies(calls, "PATCH /api/features")).toEqual([{ trend_mode: true }, { humanise: false }, { length: "short" }]);
  });

  test("keyboard: switches toggle with Space and Enter", async ({ page }) => {
    const calls = await open(page, { "PATCH /api/features": { ok: true } });
    const trend = main(page).getByRole("switch", { name: "Trend mode" });
    await trend.focus();
    await page.keyboard.press("Space");
    await expect(trend).toHaveAttribute("aria-checked", "true");
    await expect(trend).toBeEnabled();
    await trend.focus();
    await page.keyboard.press("Enter");
    await expect(trend).toHaveAttribute("aria-checked", "false");
    await expect(trend).toBeEnabled();
    expect(bodies(calls, "PATCH /api/features")).toEqual([{ trend_mode: true }, { trend_mode: false }]);
  });

  test("a failed setting save rolls back and shows the error", async ({ page }) => {
    await open(page, { "PATCH /api/features": fail(400, { error: "Trend mode must be on or off." }) });
    const trend = main(page).getByRole("switch", { name: "Trend mode" });
    await trend.click();
    await expect(alert(page)).toHaveText("Trend mode must be on or off.");
    await expect(trend).toHaveAttribute("aria-checked", "false");
  });

  test("switches stay disabled when features cannot load", async ({ page }) => {
    await mockApi(page, baseTable({ "GET /api/features": fail(500, { error: "boom" }) }));
    await page.goto("/daily");
    await expect(main(page).getByRole("switch", { name: "Trend mode" })).toBeDisabled();
    await expect(main(page).getByRole("switch", { name: "Humanise" })).toBeDisabled();
  });

  test("What's Working shows ranked topics once active; Use topic fills the box", async ({ page }) => {
    await open(page, { "GET /api/perf": PERF_ACTIVE });
    const m = main(page);
    await expect(m.getByRole("heading", { name: "What's Working" })).toBeVisible();
    await expect(m.getByText("Based on 24 logged posts")).toBeVisible();
    await expect(m.getByText("your last 4 AI ops carousels averaged 1,200 reach")).toBeVisible();
    await m.getByRole("button", { name: "Use topic" }).first().click();
    await expect(m.getByLabel("What do you want to post about?")).toHaveValue("AI ops");
  });
});

test.describe("daily: angles", () => {
  test("loading state, request body, and rendered angles", async ({ page }) => {
    const g = gate(IDEAS_OK);
    const calls = await open(page, { "POST /api/ideas": g.handler });
    const m = main(page);
    await m.getByLabel("What do you want to post about?").fill(TOPIC);
    await m.getByRole("button", { name: "Get angles" }).click();
    await expect(m.getByRole("button", { name: "Getting angles..." })).toBeDisabled();
    g.release();
    await expect(m.getByRole("heading", { name: "Step 2. Pick an angle" })).toBeVisible();
    expect(bodies(calls, "POST /api/ideas")).toEqual([{ topic: TOPIC }]);

    for (const a of ANGLES) {
      await expect(m.getByRole("heading", { level: 3, name: a.title })).toBeVisible();
      for (const h of a.hooks) await expect(m.getByText(h, { exact: true })).toBeVisible();
      await expect(m.getByText(a.why_it_could_travel)).toBeVisible();
    }
    await expect(m.getByRole("button", { name: "Draft this angle" })).toHaveCount(1);
    const link = m.getByRole("link", { name: "Open in Carousel Studio" });
    const href = new URL((await link.getAttribute("href"))!, "http://x");
    expect(href.pathname).toBe("/carousel");
    expect(Object.fromEntries(href.searchParams)).toEqual({
      date: DATE,
      topic: TOPIC,
      angle: "Checklists as a carousel",
      format: "carousel",
    });
    const pipeline = m.getByRole("navigation", { name: "Daily pipeline" });
    await expect(pipeline.getByRole("button", { name: "2. Pick Angle" })).toHaveAttribute("aria-current", "step");
  });

  test("ideas error is shown and no angles render", async ({ page }) => {
    await open(page, { "POST /api/ideas": fail(400, { error: "Type a topic first." }) });
    await main(page).getByLabel("What do you want to post about?").fill(TOPIC);
    await main(page).getByRole("button", { name: "Get angles" }).click();
    await expect(alert(page)).toHaveText("Type a topic first.");
    await expect(main(page).getByRole("heading", { name: "Step 2. Pick an angle" })).toHaveCount(0);
  });

  test("ideas 500 without a message falls back to a generic error", async ({ page }) => {
    await open(page, { "POST /api/ideas": fail(500, {}) });
    await main(page).getByLabel("What do you want to post about?").fill(TOPIC);
    await main(page).getByRole("button", { name: "Get angles" }).click();
    await expect(alert(page)).toHaveText("Something went wrong.");
  });

  test("carousel angle records the pick (draft: false) and opens Carousel Studio", async ({ page }) => {
    const calls = await open(page, { "POST /api/ideas": IDEAS_OK, "POST /api/pick": { ok: true } });
    await getAngles(page);
    await main(page).getByRole("link", { name: "Open in Carousel Studio" }).click();
    await page.waitForURL(/\/carousel\?/);
    await expect.poll(() => bodies(calls, "POST /api/pick")).toEqual([
      { date: DATE, slug: SLUG, angleTitle: "Checklists as a carousel", draft: false },
    ]);
  });
});

test.describe("daily: drafts", () => {
  test("drafting: loading state, pick request, three result cards", async ({ page }) => {
    const g = gate(PICK_OK);
    const calls = await open(page, { "POST /api/ideas": IDEAS_OK, "POST /api/pick": g.handler });
    await getAngles(page);
    const m = main(page);
    await m.getByRole("button", { name: "Draft this angle" }).click();
    await expect(m.getByRole("button", { name: "Drafting..." })).toBeDisabled();
    g.release();
    await expect(m.getByRole("heading", { name: "Step 3. Your drafts" })).toBeVisible();
    expect(bodies(calls, "POST /api/pick")).toEqual([
      { date: DATE, slug: SLUG, angleTitle: "The week-two cliff", draft: true },
    ]);
    await expect(m.getByText("Saved on this computer. Nothing is posted anywhere.")).toBeVisible();

    const li = card(page, "LinkedIn");
    await expect(li.getByText("Check result:")).toContainText("Passed");
    await expect(li.getByText("AI-tell word: leverage.")).toBeVisible();
    await expect(li.getByText(`Saved as content/daily/${DATE}/linkedin.md`)).toBeVisible();
    await expect(li.getByText(`${DRAFT_RESULTS[0].body.length} chars`)).toBeVisible();
    await expect(li.getByText("Most onboarding dies on day 8.", { exact: false }).first()).toBeVisible();

    const ig = card(page, "Instagram");
    await expect(ig.getByText("Check result:")).toContainText("Needs a fix");
    await expect(ig.getByText("Contains an emoji.")).toBeVisible();
    await expect(ig.getByText("The draft is outside the target length.")).toBeVisible();

    const fb = card(page, "Facebook");
    await expect(fb.getByText("This draft could not be made.")).toBeVisible();
    await expect(fb.getByText("This platform failed. Nothing was saved for it.")).toBeVisible();
    await expect(fb.getByRole("button", { name: "Humanise" })).toHaveCount(0);

    const pipeline = m.getByRole("navigation", { name: "Daily pipeline" });
    await expect(pipeline.getByRole("button", { name: "3. 3-Channel Drafts" })).toHaveAttribute("aria-current", "step");
    await expect(pipeline.getByRole("button", { name: "1. Topic" })).toBeEnabled();
  });

  test("pick 404 falls back to /api/draft", async ({ page }) => {
    const calls = await open(page, {
      "POST /api/ideas": IDEAS_OK,
      "POST /api/pick": fail(404, { error: "No ideas file." }),
      "POST /api/draft": { results: DRAFT_RESULTS },
    });
    await toDrafts(page);
    expect(bodies(calls, "POST /api/draft")).toEqual([{ date: DATE, topic: TOPIC, angle: "The week-two cliff" }]);
    await expect(card(page, "LinkedIn")).toBeVisible();
  });

  test("pick ok without results also falls back to /api/draft", async ({ page }) => {
    const calls = await open(page, {
      "POST /api/ideas": IDEAS_OK,
      "POST /api/pick": { ok: true },
      "POST /api/draft": { draftResults: { results: DRAFT_RESULTS } },
    });
    await toDrafts(page);
    expect(bodies(calls, "POST /api/draft")).toHaveLength(1);
  });

  test("draft error message is shown", async ({ page }) => {
    await open(page, { "POST /api/ideas": IDEAS_OK, "POST /api/pick": fail(500, { error: "Could not draft posts." }) });
    await getAngles(page);
    await main(page).getByRole("button", { name: "Draft this angle" }).click();
    await expect(alert(page)).toHaveText("Could not draft posts.");
    await expect(main(page).getByRole("heading", { name: "Step 3. Your drafts" })).toHaveCount(0);
  });

  test("an empty draft response is reported", async ({ page }) => {
    await open(page, {
      "POST /api/ideas": IDEAS_OK,
      "POST /api/pick": { ok: true },
      "POST /api/draft": { ok: true },
    });
    await getAngles(page);
    await main(page).getByRole("button", { name: "Draft this angle" }).click();
    await expect(alert(page)).toHaveText("Draft response was empty.");
  });

  test("Get angles again clears previous drafts", async ({ page }) => {
    await open(page, { "POST /api/ideas": IDEAS_OK, "POST /api/pick": PICK_OK });
    await toDrafts(page);
    await main(page).getByRole("button", { name: "Get angles" }).click();
    await expect(main(page).getByRole("heading", { name: "Step 2. Pick an angle" })).toBeVisible();
    await expect(main(page).getByRole("heading", { name: "Step 3. Your drafts" })).toHaveCount(0);
  });
});

test.describe("daily: result card actions", () => {
  const drafted = (extra: ApiTable = {}) => ({ "POST /api/ideas": IDEAS_OK, "POST /api/pick": PICK_OK, ...extra });

  test("edit text toggles a labelled textarea, updates the char count and saves on Done", async ({ page }) => {
    const calls = await open(page, drafted({ "PATCH /api/pick": { ok: true, data: { status: "draft" }, body: "Short body" } }));
    await toDrafts(page);
    const li = card(page, "LinkedIn");
    await li.getByRole("button", { name: "Edit text" }).click();
    const box = li.getByRole("textbox", { name: "LinkedIn draft body" });
    await box.fill("Short body");
    await expect(li.getByText("10 chars")).toBeVisible();
    await li.getByRole("button", { name: "Done editing" }).click();
    await expect(box).toHaveCount(0);
    await expect(li.getByText("Short body", { exact: true })).toBeVisible();
    await expect(li.getByRole("status").filter({ hasText: "Saved your edits. Review again before exporting." })).toBeVisible();
    expect(bodies(calls, "PATCH /api/pick")).toEqual([{ date: DATE, platform: "linkedin", body: "Short body" }]);
  });

  test("Done editing without changes does not save", async ({ page }) => {
    const calls = await open(page, drafted({ "PATCH /api/pick": { ok: true } }));
    await toDrafts(page);
    const li = card(page, "LinkedIn");
    await li.getByRole("button", { name: "Edit text" }).click();
    await li.getByRole("button", { name: "Done editing" }).click();
    await expect(li.getByRole("textbox", { name: "LinkedIn draft body" })).toHaveCount(0);
    expect(bodies(calls, "PATCH /api/pick")).toEqual([]);
  });

  test("a failed save keeps the editor open with the error", async ({ page }) => {
    await open(page, drafted({ "PATCH /api/pick": fail(500, { error: "Disk full." }) }));
    await toDrafts(page);
    const li = card(page, "LinkedIn");
    await li.getByRole("button", { name: "Edit text" }).click();
    await li.getByRole("textbox", { name: "LinkedIn draft body" }).fill("Short body");
    await li.getByRole("button", { name: "Done editing" }).click();
    await expect(li.getByRole("alert").filter({ hasText: "Disk full." })).toBeVisible();
    await expect(li.getByRole("textbox", { name: "LinkedIn draft body" })).toHaveValue("Short body");
  });

  test("Export Post saves unsaved edits first, and a reviewed badge resets after the save", async ({ page }) => {
    const calls = await open(page, drafted({
      "PATCH /api/pick": { ok: true },
      "POST /api/lint": { hard: [], soft: [] },
      "POST /api/export/post": { path: `exports/${DATE}-x.md` },
    }));
    await toDrafts(page);
    const li = card(page, "LinkedIn");
    await li.getByRole("checkbox", { name: "Review required (HR / Healthcare check)" }).click();
    await li.getByRole("checkbox", { name: "Mark as reviewed" }).click();
    await expect(li.getByText("Reviewed", { exact: true })).toBeVisible();
    await li.getByRole("button", { name: "Edit text" }).click();
    await li.getByRole("textbox", { name: "LinkedIn draft body" }).fill("Edited before export. 42 teams.");
    await li.getByRole("button", { name: "Export Post" }).click();
    await expect(li.getByText("Needs review", { exact: true })).toBeVisible();
    const keys = calls.map((c) => c.key).filter((k) => k === "PATCH /api/pick" || k === "POST /api/export/post");
    expect(keys.slice(-2)).toEqual(["PATCH /api/pick", "POST /api/export/post"]);
    expect(bodies(calls, "PATCH /api/pick").at(-1)).toEqual({ date: DATE, platform: "linkedin", body: "Edited before export. 42 teams." });
  });

  test("copy puts the body on the clipboard", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page, drafted());
    await toDrafts(page);
    const li = card(page, "LinkedIn");
    await li.getByRole("button", { name: "Copy" }).click();
    await expect(li.getByRole("button", { name: "Copied" })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(DRAFT_RESULTS[0].body);
  });

  test("copying again restarts the Copied timer instead of reverting early", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.clock.install();
    await open(page, drafted());
    await toDrafts(page);
    const li = card(page, "LinkedIn");
    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 100);
    await li.getByRole("button", { name: "Copy" }).click();
    await expect(li.getByRole("button", { name: "Copied" })).toBeVisible();
    await page.clock.runFor(1500);
    await li.getByRole("button", { name: "Copied" }).click();
    await page.evaluate(() => navigator.clipboard.readText());
    await page.clock.runFor(1000);
    await expect(li.getByRole("button", { name: "Copied" })).toBeVisible();
    await page.clock.runFor(1100);
    await expect(li.getByRole("button", { name: "Copy" })).toBeVisible();
  });

  test("re-lint sends the body and shows new hard issues", async ({ page }) => {
    const calls = await open(
      page,
      drafted({ "POST /api/lint": { hard: [{ id: "H2", message: "Contains an em dash." }], soft: [], passed: false } }),
    );
    await toDrafts(page);
    const li = card(page, "LinkedIn");
    await li.getByRole("button", { name: "Re-lint" }).click();
    await expect(li.getByRole("status").filter({ hasText: "Lint updated." })).toBeVisible();
    await expect(li.getByText("Contains an em dash.")).toBeVisible();
    await expect(li.getByText("Check result:")).toContainText("Needs a fix");
    expect(bodies(calls, "POST /api/lint")).toEqual([
      { platform: "linkedin", body: DRAFT_RESULTS[0].body, length: "medium", reviewRequired: false },
    ]);
  });

  test("lint string issues ('ID: message') are parsed", async ({ page }) => {
    await open(page, drafted({ "POST /api/lint": { hard: ["H3: Engagement bait."], soft: ["plain warning"] } }));
    await toDrafts(page);
    const li = card(page, "LinkedIn");
    await li.getByRole("button", { name: "Re-lint" }).click();
    await expect(li.getByText("Engagement bait.")).toBeVisible();
    await expect(li.getByText("plain warning")).toBeVisible();
  });

  test("generate variants, compare, and select one", async ({ page }) => {
    const g = gate(VARIANTS_OK);
    const calls = await open(
      page,
      drafted({
        "POST /api/variants": g.handler,
        "PATCH /api/pick": { body: VARIANTS_OK.variants[1].body, lint: { hard: [], soft: [], passed: true } },
      }),
    );
    await toDrafts(page);
    const li = card(page, "LinkedIn");
    await li.getByRole("button", { name: "Generate variants" }).click();
    await expect(li.getByRole("button", { name: "Generating variants..." })).toBeDisabled();
    await expect(li.getByRole("button", { name: "Humanise" })).toBeDisabled();
    g.release();
    await expect(li.getByRole("heading", { name: "Variants comparison" })).toBeVisible();
    await expect(li.getByText("Variant 1", { exact: true })).toBeVisible();
    await expect(li.getByText("Hook: Your checklist ends too early.")).toBeVisible();
    await expect(li.getByText("Soft warnings: 1")).toBeVisible();
    await expect(li.getByText("Hook longer than 200 characters.")).toBeVisible();
    expect(bodies(calls, "POST /api/variants")).toEqual([
      {
        date: DATE,
        platform: "linkedin",
        body: DRAFT_RESULTS[0].body,
        topic: TOPIC,
        angle: "The week-two cliff",
        length: "medium",
      },
    ]);

    await li.getByRole("button", { name: "Select variant" }).nth(1).click();
    await expect(li.getByRole("status").filter({ hasText: "Selected variant 2." })).toBeVisible();
    await expect(li.getByRole("button", { name: "Selected" })).toBeDisabled();
    expect(bodies(calls, "PATCH /api/pick")).toEqual([{ date: DATE, platform: "linkedin", selected_variant_index: 2 }]);
    await expect(li.getByText(`${VARIANTS_OK.variants[1].body.length} chars`)).toBeVisible();
  });

  test("variants switched off shows the reason; empty list shows a note", async ({ page }) => {
    let n = 0;
    await open(
      page,
      drafted({
        "POST /api/variants": () => (n++ === 0 ? { skipped: true, reason: "Variants are set to 1." } : { variants: [] }),
      }),
    );
    await toDrafts(page);
    const li = card(page, "LinkedIn");
    await li.getByRole("button", { name: "Generate variants" }).click();
    await expect(li.getByRole("status").filter({ hasText: "Variants are set to 1." })).toBeVisible();
    await li.getByRole("button", { name: "Generate variants" }).click();
    await expect(li.getByRole("status").filter({ hasText: "No variants were returned." })).toBeVisible();
  });

  test("variant errors are shown in the card", async ({ page }) => {
    await open(page, drafted({ "POST /api/variants": fail(500, { error: "Could not make variants." }) }));
    await toDrafts(page);
    const li = card(page, "LinkedIn");
    await li.getByRole("button", { name: "Generate variants" }).click();
    await expect(li.getByRole("alert")).toHaveText("Could not make variants.");
  });

  test("saved variants are loaded with GET /api/pick", async ({ page }) => {
    const withSaved = DRAFT_RESULTS.map((r) => (r.platform === "linkedin" ? { ...r, variants: 2 } : r));
    await open(page, {
      "POST /api/ideas": IDEAS_OK,
      "POST /api/pick": { draftResults: withSaved },
      "GET /api/pick": {
        variants: [
          { variant_index: 1, selected: false, body: "First hook\nbody one", data: { lint: { hard: [], soft: [] } } },
          { variant_index: 2, selected: true, body: "Second hook\nbody two", data: { lint: { hard: ["H1: Emoji."], soft: [] } } },
        ],
      },
    });
    await toDrafts(page);
    const li = card(page, "LinkedIn");
    await expect(li.getByRole("heading", { name: "Variants comparison" })).toBeVisible();
    await expect(li.getByText("Hook: Second hook")).toBeVisible();
    await expect(li.getByText("Hard issues: 1")).toBeVisible();
    await expect(li.getByRole("button", { name: "Selected" })).toBeDisabled();
  });

  test("regenerate at a new length", async ({ page }) => {
    const g = gate({ length: "long", body: "A much longer body.", previousPath: `daily/${DATE}/versions/linkedin-1.md` });
    const calls = await open(
      page,
      drafted({ "POST /api/length": g.handler, "POST /api/lint": { hard: [], soft: [], passed: true } }),
    );
    await toDrafts(page);
    const li = card(page, "LinkedIn");
    await li.getByLabel("Length").selectOption("long");
    await li.getByRole("button", { name: "Regenerate at length" }).click();
    await expect(li.getByRole("button", { name: "Regenerating..." })).toBeDisabled();
    g.release();
    await expect(li.getByRole("status").filter({ hasText: "Regenerated at long length." })).toBeVisible();
    await expect(li.getByText(`Previous version kept at content/daily/${DATE}/versions/linkedin-1.md.`)).toBeVisible();
    await expect(li.getByText("A much longer body.", { exact: true })).toBeVisible();
    await expect(li.getByText("long", { exact: true })).toBeVisible();
    expect(bodies(calls, "POST /api/length")).toEqual([
      { date: DATE, platform: "linkedin", length: "long", topic: TOPIC, angle: "The week-two cliff" },
    ]);
    expect(bodies(calls, "POST /api/lint")).toEqual([
      { platform: "linkedin", body: "A much longer body.", length: "long", reviewRequired: false },
    ]);
  });

  test("length errors are shown", async ({ page }) => {
    await open(page, drafted({ "POST /api/length": fail(400, { error: "Length must be short, medium or long." }) }));
    await toDrafts(page);
    const li = card(page, "LinkedIn");
    await li.getByRole("button", { name: "Regenerate at length" }).click();
    await expect(li.getByRole("alert")).toHaveText("Length must be short, medium or long.");
  });

  test("humanise: rewrite, diff, changes list, hide/show diff", async ({ page }) => {
    const rewrite = "Most onboarding dies on day 8.\n\nWeek two is the real job.";
    const g = gate({ rewrite, changes: ["Removed a stock phrase."], keptNumbers: true, lint: { hard: [], soft: [], passed: true } });
    const calls = await open(page, drafted({ "POST /api/humanise": g.handler }));
    await toDrafts(page);
    const li = card(page, "LinkedIn");
    await li.getByRole("button", { name: "Humanise", exact: true }).click();
    await expect(li.getByRole("button", { name: "Humanising..." })).toBeDisabled();
    g.release();
    await expect(li.getByRole("status").filter({ hasText: "Humanise pass applied." })).toBeVisible();
    await expect(li.getByRole("heading", { name: "Humanise before vs after" })).toBeVisible();
    await expect(li.getByText("Removed a stock phrase.")).toBeVisible();
    await expect(li.getByText("Line diff")).toBeVisible();
    expect(bodies(calls, "POST /api/humanise")).toEqual([{ text: DRAFT_RESULTS[0].body, date: DATE, platform: "linkedin" }]);

    await li.getByRole("button", { name: "Hide diff" }).click();
    await expect(li.getByRole("heading", { name: "Humanise before vs after" })).toHaveCount(0);
    await li.getByRole("button", { name: "Show before/after diff" }).click();
    await expect(li.getByRole("heading", { name: "Humanise before vs after" })).toBeVisible();
  });

  test("humanise notes: switched off, changed a number, empty rewrite, error", async ({ page }) => {
    const replies: Array<[number, unknown]> = [
      [200, { skipped: true, reason: "Humanise is off." }],
      [200, { keptNumbers: false, rewrite: "x" }],
      [200, { rewrite: "" }],
      [500, { error: "Humanise failed." }],
    ];
    let i = 0;
    await open(
      page,
      drafted({
        "POST /api/humanise": async (route: Route) => {
          const [status, json] = replies[i++];
          await route.fulfill({ status, json });
        },
      }),
    );
    await toDrafts(page);
    const li = card(page, "LinkedIn");
    const btn = li.getByRole("button", { name: "Humanise", exact: true });
    await btn.click();
    await expect(li.getByRole("status").filter({ hasText: "Humanise is off." })).toBeVisible();
    await btn.click();
    await expect(
      li.getByRole("status").filter({ hasText: "Humanise rewrite changed a number in the post, so the original draft was kept." }),
    ).toBeVisible();
    await btn.click();
    await expect(li.getByRole("status").filter({ hasText: "No rewrite was returned." })).toBeVisible();
    await btn.click();
    await expect(li.getByRole("alert")).toHaveText("Humanise failed.");
    await expect(li.getByRole("heading", { name: "Humanise before vs after" })).toHaveCount(0);
  });

  test("review required, then mark as reviewed", async ({ page }) => {
    const calls = await open(page, drafted({ "PATCH /api/pick": { ok: true }, "POST /api/lint": { hard: [], soft: [] } }));
    await toDrafts(page);
    const li = card(page, "LinkedIn");
    await expect(li.getByRole("checkbox", { name: "Mark as reviewed" })).toHaveCount(0);
    await li.getByRole("checkbox", { name: "Review required (HR / Healthcare check)" }).click();
    await expect(li.getByRole("status").filter({ hasText: "Marked as requiring review." })).toBeVisible();
    await expect(li.getByText("Needs review", { exact: true })).toBeVisible();
    await expect(li.getByRole("checkbox", { name: "Review required (HR / Healthcare check)" })).toBeChecked();
    await li.getByRole("checkbox", { name: "Mark as reviewed" }).click();
    await expect(li.getByRole("status").filter({ hasText: "Marked as reviewed." })).toBeVisible();
    await expect(li.getByText("Reviewed", { exact: true })).toBeVisible();
    await expect(li.getByRole("checkbox", { name: "Mark as reviewed" })).toBeChecked();
    await li.getByRole("checkbox", { name: "Review required (HR / Healthcare check)" }).click();
    await expect(li.getByRole("status").filter({ hasText: "Review requirement cleared." })).toBeVisible();
    await expect(li.getByRole("checkbox", { name: "Mark as reviewed" })).toHaveCount(0);

    expect(bodies(calls, "PATCH /api/pick")).toEqual([
      { date: DATE, platform: "linkedin", review_required: true, status: "draft" },
      { date: DATE, platform: "linkedin", review_required: true, status: "reviewed" },
      { date: DATE, platform: "linkedin", review_required: false, status: "draft" },
    ]);
    expect(bodies(calls, "POST /api/lint").map((b) => (b as { reviewRequired: boolean }).reviewRequired)).toEqual([true, false]);
  });

  test("review required flips at once while a slow PATCH is in flight", async ({ page }) => {
    const g = gate({ ok: true });
    const calls = await open(page, drafted({ "PATCH /api/pick": g.handler, "POST /api/lint": { hard: [], soft: [] } }));
    await toDrafts(page);
    const li = card(page, "LinkedIn");
    const box = li.getByRole("checkbox", { name: "Review required (HR / Healthcare check)" });
    await box.click();
    await expect(box).toBeChecked();
    await expect(box).toBeDisabled();
    await expect(li.getByText("Needs review", { exact: true })).toBeVisible();
    await expect(li.getByRole("status").filter({ hasText: "Marked as requiring review." })).toHaveCount(0);
    g.release();
    await expect(li.getByRole("status").filter({ hasText: "Marked as requiring review." })).toBeVisible();
    await expect(box).toBeChecked();
    await expect(box).toBeEnabled();
    expect(bodies(calls, "PATCH /api/pick")).toEqual([{ date: DATE, platform: "linkedin", review_required: true, status: "draft" }]);
  });

  test("review change errors roll the box back and show the error", async ({ page }) => {
    const g = gate({ error: "Bad status." }, 400);
    const calls = await open(page, drafted({ "PATCH /api/pick": g.handler }));
    await toDrafts(page);
    const li = card(page, "LinkedIn");
    const box = li.getByRole("checkbox", { name: "Review required (HR / Healthcare check)" });
    await box.click();
    await expect(box).toBeChecked();
    g.release();
    await expect(li.getByRole("alert")).toHaveText("Bad status.");
    await expect(box).not.toBeChecked();
    await expect(li.getByText("Needs review", { exact: true })).toHaveCount(0);
    await expect(li.getByRole("checkbox", { name: "Mark as reviewed" })).toHaveCount(0);
    expect(bodies(calls, "PATCH /api/pick")).toEqual([{ date: DATE, platform: "linkedin", review_required: true, status: "draft" }]);
  });

  test("mark as reviewed flips at once and rolls back when the PATCH fails", async ({ page }) => {
    let release!: () => void;
    let n = 0;
    const calls = await open(
      page,
      drafted({
        "PATCH /api/pick": async (route: Route) => {
          n += 1;
          if (n === 1) return route.fulfill({ json: { ok: true } });
          await new Promise<void>((r) => (release = r));
          await route.fulfill({ status: 409, json: { error: "Draft changed on disk." } });
        },
        "POST /api/lint": { hard: [], soft: [] },
      }),
    );
    await toDrafts(page);
    const li = card(page, "LinkedIn");
    await li.getByRole("checkbox", { name: "Review required (HR / Healthcare check)" }).click();
    await expect(li.getByRole("status").filter({ hasText: "Marked as requiring review." })).toBeVisible();
    const reviewedBox = li.getByRole("checkbox", { name: "Mark as reviewed" });
    await reviewedBox.click();
    await expect(reviewedBox).toBeChecked();
    await expect(li.getByText("Reviewed", { exact: true })).toBeVisible();
    await expect.poll(() => n).toBe(2);
    release();
    await expect(li.getByRole("alert")).toHaveText("Draft changed on disk.");
    await expect(reviewedBox).not.toBeChecked();
    await expect(li.getByText("Needs review", { exact: true })).toBeVisible();
    expect(bodies(calls, "PATCH /api/pick")).toEqual([
      { date: DATE, platform: "linkedin", review_required: true, status: "draft" },
      { date: DATE, platform: "linkedin", review_required: true, status: "reviewed" },
    ]);
  });

  test("Export Post is disabled with the hard fails as its description, and enabled on a clean card", async ({ page }) => {
    const calls = await open(page, drafted({ "POST /api/export/post": { path: `exports/${DATE}-x.md` } }));
    await toDrafts(page);
    const ig = card(page, "Instagram");
    const igExport = ig.getByRole("button", { name: "Export Post" });
    await expect(igExport).toBeDisabled();
    await expect(igExport).toHaveAccessibleDescription("Contains an emoji.");
    await expect(ig.getByRole("button", { name: "Re-lint" })).toBeEnabled();

    const li = card(page, "LinkedIn");
    const liExport = li.getByRole("button", { name: "Export Post" });
    await expect(liExport).toBeEnabled();
    await expect(liExport).not.toHaveAttribute("aria-describedby");
    await expect(liExport).toHaveAccessibleDescription("");
    expect(bodies(calls, "POST /api/export/post")).toEqual([]);
  });

  test("Export Post re-enables once a re-lint clears the hard fails", async ({ page }) => {
    await open(page, drafted({ "POST /api/lint": { hard: [], soft: [], passed: true } }));
    await toDrafts(page);
    const ig = card(page, "Instagram");
    await expect(ig.getByRole("button", { name: "Export Post" })).toBeDisabled();
    await ig.getByRole("button", { name: "Re-lint" }).click();
    await expect(ig.getByRole("status").filter({ hasText: "Lint updated." })).toBeVisible();
    await expect(ig.getByRole("button", { name: "Export Post" })).toBeEnabled();
    await expect(ig.getByText("Contains an emoji.")).toHaveCount(0);
  });

  test("export blocked on the server shows every reason", async ({ page }) => {
    const calls = await open(
      page,
      drafted({
        "POST /api/export/post": fail(422, {
          error: "Export blocked.",
          reasons: ["Fix hard lint failures first.", "Tick review first."],
          hardFails: ["H1"],
          reviewBlocked: true,
        }),
      }),
    );
    await toDrafts(page);
    const li = card(page, "LinkedIn");
    await li.getByRole("button", { name: "Export Post" }).click();
    await expect(li.getByRole("alert")).toHaveText("Fix hard lint failures first. Tick review first.");
    await expect(li.getByText("Exported", { exact: true })).toHaveCount(0);
    expect(bodies(calls, "POST /api/export/post")).toEqual([{ date: DATE, channel: "linkedin" }]);
  });

  test("export error without reasons falls back to the error text", async ({ page }) => {
    await open(page, drafted({ "POST /api/export/post": fail(500, { error: "Could not export the post." }) }));
    await toDrafts(page);
    const li = card(page, "LinkedIn");
    await li.getByRole("button", { name: "Export Post" }).click();
    await expect(li.getByRole("alert")).toHaveText("Could not export the post.");
  });

  test("successful export shows the file path and Exported badge", async ({ page }) => {
    const g = gate({ path: `exports/${DATE}-linkedin.md`, date: DATE, platform: "linkedin", markdown: "x" });
    await open(page, drafted({ "POST /api/export/post": g.handler }));
    await toDrafts(page);
    const li = card(page, "LinkedIn");
    await li.getByRole("button", { name: "Export Post" }).click();
    await expect(li.getByRole("button", { name: "Exporting..." })).toBeDisabled();
    g.release();
    await expect(
      li.getByRole("status").filter({ hasText: `Exported to content/exports/${DATE}-linkedin.md (status: exported).` }),
    ).toBeVisible();
    await expect(li.getByText("Exported", { exact: true })).toBeVisible();
    await expect(li.getByText(`content/exports/${DATE}-linkedin.md`, { exact: true })).toBeVisible();
  });

  test("edit rating is saved", async ({ page }) => {
    const calls = await open(page, drafted({ "PATCH /api/pick": { ok: true } }));
    await toDrafts(page);
    const li = card(page, "LinkedIn");
    await expect(li.getByLabel("Edit rating")).toHaveValue("");
    await li.getByLabel("Edit rating").selectOption("4");
    await expect(li.getByRole("status").filter({ hasText: "Saved edit rating (4/5)." })).toBeVisible();
    expect(bodies(calls, "PATCH /api/pick")).toEqual([{ date: DATE, platform: "linkedin", edit_rating: 4 }]);
  });

  test("all card actions are disabled while one is running", async ({ page }) => {
    const g = gate({ hard: [], soft: [] });
    await open(page, drafted({ "POST /api/lint": g.handler }));
    await toDrafts(page);
    const li = card(page, "LinkedIn");
    await li.getByRole("button", { name: "Re-lint" }).click();
    await expect(li.getByRole("button", { name: "Linting..." })).toBeDisabled();
    for (const name of ["Humanise", "Generate variants", "Regenerate at length", "Export Post"]) {
      await expect(li.getByRole("button", { name, exact: true })).toBeDisabled();
    }
    await expect(li.getByRole("checkbox", { name: "Review required (HR / Healthcare check)" })).toBeDisabled();
    await expect(li.getByLabel("Edit rating")).toBeDisabled();
    await expect(card(page, "Instagram").getByRole("button", { name: "Re-lint" })).toBeEnabled();
    g.release();
    await expect(li.getByRole("button", { name: "Re-lint" })).toBeEnabled();
  });
});
