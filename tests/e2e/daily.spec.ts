import { expect, test, type Locator, type Page, type Route } from "@playwright/test";
import { holdHydration, mockApi, type ApiTable } from "./helpers";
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
} from "./mocks/daily";

type Channel = "LinkedIn" | "Instagram" | "Facebook";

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
const alertWith = (scope: Locator, text: string) => scope.getByRole("alert").filter({ hasText: text });
const statusWith = (scope: Locator, text: string) => scope.getByRole("status").filter({ hasText: text });
const toast = (page: Page, text: string) => page.getByRole("status", { name: "Notifications" }).getByRole("listitem").filter({ hasText: text });
const topicBox = (page: Page) => main(page).getByRole("textbox", { name: "What do you want to post about?" });
const steps = (page: Page) => main(page).getByRole("list", { name: "Daily steps" });
const step = (page: Page, index: number) => steps(page).getByRole("listitem").nth(index);
const anglesGroup = (page: Page) => main(page).getByRole("radiogroup", { name: "Pick an angle" });
const channels = (page: Page) => main(page).getByRole("tablist", { name: "Channels" });
const tab = (page: Page, name: Channel) => channels(page).getByRole("tab", { name: new RegExp(`^${name}`) });
const needsReview = (scope: Locator) => scope.getByRole("checkbox", { name: /^Needs review before export/ });
const rating = (scope: Locator) => scope.getByRole("radiogroup", { name: "How much did you edit it?" });

async function open(page: Page, table: ApiTable = {}) {
  const calls = await mockApi(page, baseTable(table));
  await page.goto("/daily");
  await expect(main(page).getByRole("switch", { name: "Trend mode" })).toBeEnabled();
  return calls;
}

async function askAngles(page: Page) {
  await topicBox(page).fill(TOPIC);
  await main(page).getByRole("button", { name: "Get angles" }).click();
}

async function getAngles(page: Page) {
  await askAngles(page);
  await expect(anglesGroup(page)).toBeVisible();
}

async function askDrafts(page: Page) {
  await getAngles(page);
  await main(page).getByRole("button", { name: "Draft this angle" }).click();
}

async function toDrafts(page: Page) {
  await askDrafts(page);
  await expect(channels(page)).toBeVisible();
}

async function card(page: Page, name: Channel): Promise<Locator> {
  await tab(page, name).click();
  const panel = main(page).getByRole("tabpanel", { name: new RegExp(`^${name}`) });
  await expect(panel).toBeVisible();
  return panel;
}

const pick = (radio: Locator) => radio.click({ force: true });

const bodies = (calls: { key: string; body: unknown }[], key: string) =>
  calls.filter((c) => c.key === key).map((c) => c.body);

test.describe("daily: topic and options", () => {
  test("initial state: hydrated options, disabled submit, later steps locked", async ({ page }) => {
    await open(page);
    const m = main(page);
    await expect(m.getByRole("switch", { name: "Trend mode" })).toHaveAttribute("aria-checked", "false");
    await expect(m.getByRole("switch", { name: "Humanise" })).toHaveAttribute("aria-checked", "true");
    await expect(m.getByRole("radiogroup", { name: "Length" }).getByRole("radio", { name: "Medium" })).toBeChecked();
    await expect(m.getByText("Trend mode is off, so angles come from your topic only.")).toBeVisible();
    await expect(m.getByRole("button", { name: "Get angles" })).toBeDisabled();
    await expect(m.getByText("0 of 300 characters")).toBeVisible();
    await expect(steps(page).getByRole("listitem")).toHaveCount(3);
    await expect(step(page, 0)).toHaveAttribute("aria-current", "step");
    await expect(step(page, 0)).toContainText("Topic");
    await expect(step(page, 1)).toContainText("Angle");
    await expect(step(page, 2)).toContainText("Drafts");
    await expect(steps(page).getByRole("button")).toHaveCount(0);
    await expect(m.getByRole("heading", { name: "What's working" })).toHaveCount(0);

    await topicBox(page).fill("  ");
    await expect(m.getByRole("button", { name: "Get angles" })).toBeDisabled();
    await topicBox(page).fill("abc");
    await expect(m.getByText("3 of 300 characters")).toBeVisible();
    await expect(m.getByRole("button", { name: "Get angles" })).toBeEnabled();
  });

  test("saved options are in the server-rendered page; topic prefilled from ?topic=", async ({ page }) => {
    await mockApi(page, baseTable());
    const release = await holdHydration(page);
    await page.goto(`/daily?topic=${encodeURIComponent("Prefilled topic")}`, { waitUntil: "commit" });
    const m = main(page);
    const medium = m.getByRole("radiogroup", { name: "Length" }).getByRole("radio", { name: "Medium" });
    const check = async () => {
      await expect(topicBox(page)).toHaveValue("Prefilled topic");
      await expect(medium).toBeChecked();
      await expect(medium).toBeEnabled();
      await expect(m.getByRole("switch", { name: "Trend mode" })).toHaveAttribute("aria-checked", "false");
      await expect(m.getByRole("switch", { name: "Trend mode" })).toBeEnabled();
      await expect(m.getByRole("switch", { name: "Humanise" })).toHaveAttribute("aria-checked", "true");
    };
    await check();
    release();
    await page.waitForLoadState("networkidle");
    await check();
  });

  test("trend, humanise and length controls PATCH /api/features", async ({ page }) => {
    const calls = await open(page, { "PATCH /api/features": { ok: true, message: "Saved." } });
    const m = main(page);
    const length = m.getByRole("radiogroup", { name: "Length" });
    await m.getByRole("switch", { name: "Trend mode" }).click();
    await expect(m.getByRole("switch", { name: "Trend mode" })).toHaveAttribute("aria-checked", "true");
    await expect(m.getByRole("switch", { name: "Trend mode" })).toBeEnabled();
    await expect(m.getByText("Trend mode is on, so angles draw on a live web search.")).toBeVisible();
    await m.getByRole("switch", { name: "Humanise" }).click();
    await expect(m.getByRole("switch", { name: "Humanise" })).toHaveAttribute("aria-checked", "false");
    await expect(m.getByRole("switch", { name: "Humanise" })).toBeEnabled();
    await pick(length.getByRole("radio", { name: "Short" }));
    await expect(length.getByRole("radio", { name: "Short" })).toBeChecked();
    await expect(length.getByRole("radio", { name: "Short" })).toBeEnabled();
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

  test("a failed option save rolls back and shows the error", async ({ page }) => {
    await open(page, { "PATCH /api/features": fail(400, { error: "Trend mode must be on or off." }) });
    const trend = main(page).getByRole("switch", { name: "Trend mode" });
    await trend.click();
    await expect(alertWith(main(page), "Trend mode must be on or off.")).toBeVisible();
    await expect(trend).toHaveAttribute("aria-checked", "false");
  });

  test("What's working shows ranked topics once active; Use topic fills the box", async ({ page }) => {
    await open(page, { "GET /api/perf": PERF_ACTIVE });
    const m = main(page);
    await expect(m.getByRole("heading", { name: "What's working" })).toBeVisible();
    await expect(m.getByText("Based on 24 logged posts")).toBeVisible();
    await expect(m.getByText("your last 4 AI ops carousels averaged 1,200 reach")).toBeVisible();
    await m.getByRole("button", { name: "Use topic AI ops" }).click();
    await expect(topicBox(page)).toHaveValue("AI ops");
  });
});

test.describe("daily: angles", () => {
  test("loading state, request body, and rendered angles", async ({ page }) => {
    const g = gate(IDEAS_OK);
    const calls = await open(page, { "POST /api/ideas": g.handler });
    const m = main(page);
    await askAngles(page);
    await expect(m.getByRole("heading", { name: "Pick an angle" })).toBeFocused();
    await expect(m.getByText(`Getting angles for “${TOPIC}”. This can take a minute.`)).toBeVisible();
    await expect(statusWith(m, "Getting angles.")).toHaveCount(1);
    await expect(m.getByRole("button", { name: "Get angles" })).toHaveCount(0);
    await expect(steps(page).getByRole("button")).toHaveCount(0);
    await expect(step(page, 1)).toContainText("Getting angles");
    g.release();
    await expect(anglesGroup(page)).toBeVisible();
    expect(bodies(calls, "POST /api/ideas")).toEqual([{ topic: TOPIC }]);

    for (const a of ANGLES) {
      await expect(m.getByRole("heading", { level: 3, name: a.title })).toBeVisible();
      for (const h of a.hooks) await expect(m.getByText(h, { exact: true })).toBeVisible();
      await expect(m.getByText(a.why_it_could_travel)).toBeVisible();
    }
    await expect(anglesGroup(page).getByRole("radio")).toHaveCount(ANGLES.length);
    await expect(anglesGroup(page).getByRole("radio", { name: "The week-two cliff" })).toBeChecked();
    await expect(m.getByRole("button", { name: "Draft this angle" })).toHaveCount(1);
    await expect(m.getByRole("link", { name: "Open in Carousel" })).toHaveCount(0);

    await pick(anglesGroup(page).getByRole("radio", { name: "Checklists as a carousel" }));
    await expect(m.getByRole("button", { name: "Draft this angle" })).toHaveCount(0);
    const link = m.getByRole("link", { name: "Open in Carousel" });
    const href = new URL((await link.getAttribute("href"))!, "http://x");
    expect(href.pathname).toBe("/carousel");
    expect(Object.fromEntries(href.searchParams)).toEqual({
      date: DATE,
      topic: TOPIC,
      angle: "Checklists as a carousel",
      format: "carousel",
    });
    await expect(step(page, 1)).toHaveAttribute("aria-current", "step");
    await expect(step(page, 1)).toContainText("2 angles to choose from");
    await expect(step(page, 0)).toContainText(TOPIC);
    await expect(steps(page).getByRole("button", { name: /Topic/ })).toBeEnabled();
  });

  test("ideas error is shown with a retry and no angles render", async ({ page }) => {
    const calls = await open(page, { "POST /api/ideas": fail(400, { error: "Type a topic first." }) });
    const m = main(page);
    await askAngles(page);
    await expect(alertWith(m, "Type a topic first.")).toBeVisible();
    await expect(anglesGroup(page)).toHaveCount(0);
    await expect(m.getByRole("button", { name: "Draft this angle" })).toHaveCount(0);
    await m.getByRole("button", { name: "Try again" }).click();
    await expect.poll(() => bodies(calls, "POST /api/ideas")).toEqual([{ topic: TOPIC }, { topic: TOPIC }]);
    await expect(alertWith(m, "Type a topic first.")).toBeVisible();
    await m.getByRole("button", { name: "Change topic" }).click();
    await expect(topicBox(page)).toHaveValue(TOPIC);
  });

  test("ideas 500 without a message falls back to a plain error", async ({ page }) => {
    await open(page, { "POST /api/ideas": fail(500, {}) });
    await askAngles(page);
    await expect(alertWith(main(page), "Could not get angles. Check your connection and Settings, then try again.")).toBeVisible();
  });

  test("an empty list of angles is explained", async ({ page }) => {
    await open(page, { "POST /api/ideas": { ...IDEAS_OK, angles: [] } });
    const m = main(page);
    await askAngles(page);
    await expect(m.getByText("No angles came back")).toBeVisible();
    await expect(anglesGroup(page)).toHaveCount(0);
    await m.getByRole("button", { name: "Change topic" }).click();
    await expect(topicBox(page)).toBeVisible();
  });

  test("carousel angle records the pick (draft: false) and opens Carousel", async ({ page }) => {
    const calls = await open(page, { "POST /api/ideas": IDEAS_OK, "POST /api/pick": { ok: true } });
    await getAngles(page);
    await pick(anglesGroup(page).getByRole("radio", { name: "Checklists as a carousel" }));
    await main(page).getByRole("link", { name: "Open in Carousel" }).click();
    await page.waitForURL(/\/carousel\?/);
    await expect.poll(() => bodies(calls, "POST /api/pick")).toEqual([
      { date: DATE, slug: SLUG, angleTitle: "Checklists as a carousel", draft: false },
    ]);
  });
});

test.describe("daily: drafts", () => {
  test("drafting: loading state, pick request, one tab per channel with its status", async ({ page }) => {
    const g = gate(PICK_OK);
    const calls = await open(page, { "POST /api/ideas": IDEAS_OK, "POST /api/pick": g.handler });
    const m = main(page);
    await askDrafts(page);
    await expect(m.getByRole("heading", { name: "Your drafts" })).toBeFocused();
    await expect(m.getByText("Drafting one post per channel. This can take a minute.")).toBeVisible();
    await expect(statusWith(m, "Drafting your posts.")).toHaveCount(1);
    await expect(m.getByRole("button", { name: "Draft this angle" })).toHaveCount(0);
    await expect(steps(page).getByRole("button")).toHaveCount(0);
    await expect(channels(page)).toHaveCount(0);
    g.release();
    await expect(channels(page)).toBeVisible();
    expect(bodies(calls, "POST /api/pick")).toEqual([
      { date: DATE, slug: SLUG, angleTitle: "The week-two cliff", draft: true },
    ]);
    await expect(m.getByText("Saved as you go. Nothing is posted anywhere.")).toBeVisible();

    await expect(channels(page).getByRole("tab")).toHaveCount(3);
    await expect(tab(page, "LinkedIn")).toHaveAccessibleName(`LinkedIn, passed, ${DRAFT_RESULTS[0].body.length} characters`);
    await expect(tab(page, "Instagram")).toHaveAccessibleName(`Instagram, needs a fix, ${DRAFT_RESULTS[1].body.length} characters`);
    await expect(tab(page, "Facebook")).toHaveAccessibleName("Facebook, not drafted");
    await expect(tab(page, "LinkedIn")).toHaveAttribute("aria-selected", "true");
    await expect(m.getByRole("tabpanel")).toHaveCount(1);

    const li = await card(page, "LinkedIn");
    await expect(li.getByRole("region", { name: "Checks" })).toContainText("Passed");
    await expect(li.getByText("AI-tell word: leverage.")).toBeVisible();
    await expect(li.getByText("0 blocking issues · 1 warning")).toBeVisible();
    await expect(li.getByText(`content/daily/${DATE}/linkedin.md`, { exact: true })).toBeVisible();
    await expect(li.getByText(`Medium length · ${DRAFT_RESULTS[0].body.length} characters`)).toBeVisible();
    await expect(li.getByText("Most onboarding dies on day 8.", { exact: false }).first()).toBeVisible();
    await expect(li.getByRole("button", { name: "Export post" })).toHaveCount(1);

    const ig = await card(page, "Instagram");
    await expect(ig.getByRole("region", { name: "Checks" })).toContainText("Needs a fix");
    await expect(ig.getByText("Contains an emoji.")).toBeVisible();
    await expect(ig.getByText("The draft is outside the target length.")).toBeVisible();

    const fb = await card(page, "Facebook");
    await expect(fb.getByText("The Facebook draft could not be made.")).toBeVisible();
    await expect(fb.getByText("This channel failed. Nothing was saved for it.")).toBeVisible();
    await expect(fb.getByRole("button", { name: "Humanise" })).toHaveCount(0);
    await expect(fb.getByRole("button", { name: "Back to angles" })).toBeVisible();

    await expect(step(page, 2)).toHaveAttribute("aria-current", "step");
    await expect(step(page, 2)).toContainText("1 of 3 pass checks");
    await expect(step(page, 1)).toContainText("The week-two cliff");
    await expect(steps(page).getByRole("button", { name: /Topic/ })).toBeEnabled();
  });

  test("pick 404 falls back to /api/draft", async ({ page }) => {
    const calls = await open(page, {
      "POST /api/ideas": IDEAS_OK,
      "POST /api/pick": fail(404, { error: "No ideas file." }),
      "POST /api/draft": { results: DRAFT_RESULTS },
    });
    await toDrafts(page);
    expect(bodies(calls, "POST /api/draft")).toEqual([{ date: DATE, topic: TOPIC, angle: "The week-two cliff" }]);
    await expect(await card(page, "LinkedIn")).toBeVisible();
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

  test("draft error message is shown with a retry", async ({ page }) => {
    const calls = await open(page, { "POST /api/ideas": IDEAS_OK, "POST /api/pick": fail(500, { error: "Could not draft posts." }) });
    const m = main(page);
    await askDrafts(page);
    await expect(alertWith(m, "Could not draft posts.")).toBeVisible();
    await expect(channels(page)).toHaveCount(0);
    await m.getByRole("button", { name: "Try again" }).click();
    const pick = { date: DATE, slug: SLUG, angleTitle: "The week-two cliff", draft: true };
    await expect.poll(() => bodies(calls, "POST /api/pick")).toEqual([pick, pick]);
    await expect(alertWith(m, "Could not draft posts.")).toBeVisible();
    await m.getByRole("button", { name: "Pick another angle" }).click();
    await expect(anglesGroup(page)).toBeVisible();
  });

  test("an empty draft response is reported", async ({ page }) => {
    await open(page, {
      "POST /api/ideas": IDEAS_OK,
      "POST /api/pick": { ok: true },
      "POST /api/draft": { ok: true },
    });
    await askDrafts(page);
    await expect(alertWith(main(page), "The draft response was empty. Try again.")).toBeVisible();
  });

  test("getting angles again clears previous drafts", async ({ page }) => {
    await open(page, { "POST /api/ideas": IDEAS_OK, "POST /api/pick": PICK_OK });
    await toDrafts(page);
    await steps(page).getByRole("button", { name: /Topic/ }).click();
    await expect(topicBox(page)).toHaveValue(TOPIC);
    await main(page).getByRole("button", { name: "Get angles" }).click();
    await expect(anglesGroup(page)).toBeVisible();
    await expect(channels(page)).toHaveCount(0);
    await expect(steps(page).getByRole("button", { name: /Drafts/ })).toHaveCount(0);
    await expect(step(page, 2)).toContainText("One per channel");
  });

  test("going back through the steps keeps the angles and the drafts", async ({ page }) => {
    const calls = await open(page, { "POST /api/ideas": IDEAS_OK, "POST /api/pick": PICK_OK, "PATCH /api/pick": { ok: true } });
    const m = main(page);
    await toDrafts(page);
    const li = await card(page, "LinkedIn");
    await pick(rating(li).getByRole("radio", { name: /^4 of 5/ }));
    await expect(statusWith(li, "Saved edit rating (4 of 5).")).toBeVisible();

    await steps(page).getByRole("button", { name: /Angle/ }).click();
    await expect(m.getByRole("heading", { name: "Pick an angle" })).toBeFocused();
    await expect(anglesGroup(page).getByRole("radio", { name: "The week-two cliff" })).toBeChecked();
    await expect(channels(page)).toBeHidden();

    await steps(page).getByRole("button", { name: /Topic/ }).click();
    await expect(topicBox(page)).toHaveValue(TOPIC);
    await expect(step(page, 0)).toHaveAttribute("aria-current", "step");

    await steps(page).getByRole("button", { name: /Drafts/ }).click();
    await expect(m.getByRole("heading", { name: "Your drafts" })).toBeFocused();
    await expect(tab(page, "LinkedIn")).toHaveAttribute("aria-selected", "true");
    await expect(rating(li).getByRole("radio", { name: /^4 of 5/ })).toBeChecked();
    expect(bodies(calls, "POST /api/ideas")).toHaveLength(1);
    expect(bodies(calls, "POST /api/pick")).toHaveLength(1);
  });

  test("retrying a failed channel shows its saved text and keeps unsaved edits in the other channels", async ({ page }) => {
    const text = "Week two is where new hires go quiet.";
    const calls = await open(page, {
      "POST /api/ideas": IDEAS_OK,
      "POST /api/pick": PICK_OK,
      "POST /api/draft": {
        results: [{ ...DRAFT_RESULTS[0], platform: "facebook", path: `daily/${DATE}/facebook.md`, body: text, soft: [] }],
      },
    });
    await toDrafts(page);
    const li = await card(page, "LinkedIn");
    await li.getByRole("button", { name: "Edit LinkedIn draft", exact: true }).click();
    await li.getByRole("textbox", { name: "LinkedIn draft body" }).fill("My unsaved LinkedIn text.");

    const fb = await card(page, "Facebook");
    await fb.getByRole("button", { name: "Try Facebook again" }).click();
    await expect(fb.getByText(text, { exact: true })).toBeVisible();
    await expect(fb.getByText("This draft is empty.", { exact: false })).toHaveCount(0);
    await expect(tab(page, "Facebook")).toHaveAccessibleName(`Facebook, passed, ${text.length} characters`);
    expect(bodies(calls, "POST /api/draft")).toEqual([{ date: DATE, topic: TOPIC, angle: "The week-two cliff", platforms: ["facebook"] }]);

    await tab(page, "LinkedIn").click();
    await expect(li.getByRole("textbox", { name: "LinkedIn draft body" })).toHaveValue("My unsaved LinkedIn text.");
  });

  test("a second angle that cannot be drafted leaves saved and unsaved edits on the cards", async ({ page }) => {
    const second = { ...ANGLES[0], title: "The buddy system" };
    const conflict = gate({ error: "Drafts for this date already exist. Nothing was overwritten." }, 409);
    let picks = 0;
    await open(page, {
      "POST /api/ideas": { ...IDEAS_OK, angles: [...ANGLES, second] },
      "POST /api/pick": (route: Route) => (picks++ === 0 ? PICK_OK : conflict.handler(route)),
      "PATCH /api/pick": (_route: Route, body: unknown) => ({
        ok: true,
        path: `daily/${DATE}/linkedin.md`,
        data: { status: "draft", lint: { hard: [], soft: [] } },
        ...(body as { body: string }),
      }),
    });
    await toDrafts(page);
    const li = await card(page, "LinkedIn");
    await li.getByRole("button", { name: "Edit LinkedIn draft", exact: true }).click();
    await li.getByRole("textbox", { name: "LinkedIn draft body" }).fill("Saved LinkedIn edit.");
    await li.getByRole("button", { name: "Done editing LinkedIn draft" }).click();
    await expect(li.getByText("Saved LinkedIn edit.", { exact: true })).toBeVisible();
    const ig = await card(page, "Instagram");
    await ig.getByRole("button", { name: "Edit Instagram draft", exact: true }).click();
    await ig.getByRole("textbox", { name: "Instagram draft body" }).fill("Unsaved Instagram edit.");

    await steps(page).getByRole("button", { name: /Angle/ }).click();
    await pick(anglesGroup(page).getByRole("radio", { name: "The buddy system" }));
    await main(page).getByRole("button", { name: "Draft this angle" }).click();
    await expect(channels(page)).toHaveCount(0);
    await expect(main(page).getByRole("tabpanel")).toHaveCount(0);
    conflict.release();
    await expect(alertWith(main(page), "Drafts for this date already exist. Nothing was overwritten.")).toBeVisible();
    await expect(ig.getByRole("textbox", { name: "Instagram draft body" })).toHaveValue("Unsaved Instagram edit.");
    await tab(page, "LinkedIn").click();
    await expect(li.getByText("Saved LinkedIn edit.", { exact: true })).toBeVisible();
  });

  test("keyboard: arrow keys move between channel tabs", async ({ page }) => {
    await open(page, { "POST /api/ideas": IDEAS_OK, "POST /api/pick": PICK_OK });
    await toDrafts(page);
    await tab(page, "LinkedIn").focus();
    await page.keyboard.press("ArrowRight");
    await expect(tab(page, "Instagram")).toBeFocused();
    await expect(tab(page, "Instagram")).toHaveAttribute("aria-selected", "true");
    await expect(main(page).getByRole("tabpanel", { name: /^Instagram/ })).toBeVisible();
    await expect(main(page).getByRole("tabpanel")).toHaveCount(1);
    await page.keyboard.press("End");
    await expect(tab(page, "Facebook")).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("ArrowRight");
    await expect(tab(page, "LinkedIn")).toHaveAttribute("aria-selected", "true");
  });
});

test.describe("daily: channel actions", () => {
  const drafted = (extra: ApiTable = {}) => ({ "POST /api/ideas": IDEAS_OK, "POST /api/pick": PICK_OK, ...extra });

  test("edit toggles a labelled textarea, updates the character count and saves on Done", async ({ page }) => {
    const calls = await open(page, drafted({ "PATCH /api/pick": { ok: true, data: { status: "draft" }, body: "Short body" } }));
    await toDrafts(page);
    const li = await card(page, "LinkedIn");
    await li.getByRole("button", { name: "Edit LinkedIn draft", exact: true }).click();
    const box = li.getByRole("textbox", { name: "LinkedIn draft body" });
    await expect(box).toBeFocused();
    await box.fill("Short body");
    await expect(li.getByText("Medium length · 10 characters")).toBeVisible();
    await expect(tab(page, "LinkedIn")).toHaveAccessibleName("LinkedIn, unsaved edits, 10 characters");
    await li.getByRole("button", { name: "Done editing LinkedIn draft" }).click();
    await expect(box).toHaveCount(0);
    await expect(li.getByText("Short body", { exact: true })).toBeVisible();
    await expect(toast(page, "LinkedIn edits saved. Review again before exporting.")).toBeVisible();
    await expect(tab(page, "LinkedIn")).toHaveAccessibleName("LinkedIn, passed, 10 characters");
    expect(bodies(calls, "PATCH /api/pick")).toEqual([{ date: DATE, platform: "linkedin", body: "Short body" }]);
  });

  test("Done editing without changes does not save", async ({ page }) => {
    const calls = await open(page, drafted({ "PATCH /api/pick": { ok: true } }));
    await toDrafts(page);
    const li = await card(page, "LinkedIn");
    await li.getByRole("button", { name: "Edit LinkedIn draft", exact: true }).click();
    await li.getByRole("button", { name: "Done editing LinkedIn draft" }).click();
    await expect(li.getByRole("textbox", { name: "LinkedIn draft body" })).toHaveCount(0);
    expect(bodies(calls, "PATCH /api/pick")).toEqual([]);
  });

  test("a failed save keeps the editor open with the error, flags the tab and can be retried", async ({ page }) => {
    const calls = await open(page, drafted({ "PATCH /api/pick": fail(500, { error: "Disk full." }) }));
    await toDrafts(page);
    const li = await card(page, "LinkedIn");
    await li.getByRole("button", { name: "Edit LinkedIn draft", exact: true }).click();
    await li.getByRole("textbox", { name: "LinkedIn draft body" }).fill("Short body");
    await li.getByRole("button", { name: "Done editing LinkedIn draft" }).click();
    await expect(alertWith(li, "Disk full.")).toBeVisible();
    await expect(li.getByRole("textbox", { name: "LinkedIn draft body" })).toHaveValue("Short body");
    await expect(tab(page, "LinkedIn")).toHaveAccessibleName("LinkedIn, action failed, 10 characters");
    await li.getByRole("button", { name: "Try again" }).click();
    const save = { date: DATE, platform: "linkedin", body: "Short body" };
    await expect.poll(() => bodies(calls, "PATCH /api/pick")).toEqual([save, save]);
    await expect(alertWith(li, "Disk full.")).toBeVisible();
    await expect(li.getByRole("textbox", { name: "LinkedIn draft body" })).toHaveValue("Short body");
  });

  test("Export post saves unsaved edits first, and a reviewed badge resets after the save", async ({ page }) => {
    const calls = await open(page, drafted({
      "PATCH /api/pick": { ok: true },
      "POST /api/lint": { hard: [], soft: [] },
      "POST /api/export/post": { path: `exports/${DATE}-x.md` },
    }));
    await toDrafts(page);
    const li = await card(page, "LinkedIn");
    await needsReview(li).click();
    await li.getByRole("checkbox", { name: "Mark as reviewed" }).click();
    await expect(li.getByText("Reviewed", { exact: true })).toBeVisible();
    await expect(tab(page, "LinkedIn")).toHaveAccessibleName(/^LinkedIn, reviewed/);
    await li.getByRole("button", { name: "Edit LinkedIn draft", exact: true }).click();
    await li.getByRole("textbox", { name: "LinkedIn draft body" }).fill("Edited before export. 42 teams.");
    await li.getByRole("button", { name: "Export post" }).click();
    await expect(li.getByText("Needs review", { exact: true })).toBeVisible();
    const keys = calls.map((c) => c.key).filter((k) => k === "PATCH /api/pick" || k === "POST /api/export/post");
    expect(keys.slice(-2)).toEqual(["PATCH /api/pick", "POST /api/export/post"]);
    expect(bodies(calls, "PATCH /api/pick").at(-1)).toEqual({ date: DATE, platform: "linkedin", body: "Edited before export. 42 teams." });
  });

  test("copy puts the body on the clipboard", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page, drafted());
    await toDrafts(page);
    const li = await card(page, "LinkedIn");
    await li.getByRole("button", { name: "Copy LinkedIn draft", exact: true }).click();
    await expect(li.getByRole("button", { name: "Copied LinkedIn draft" })).toBeVisible();
    await expect(toast(page, "LinkedIn draft copied.")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(DRAFT_RESULTS[0].body);
  });

  test("copy file path puts the saved path on the clipboard", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page, drafted());
    await toDrafts(page);
    const li = await card(page, "LinkedIn");
    await li.getByRole("region", { name: "File" }).getByRole("button", { name: "Copy path" }).click();
    await expect(toast(page, "LinkedIn file path copied.")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`content/daily/${DATE}/linkedin.md`);
  });

  test("copying again restarts the Copied timer instead of reverting early", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.clock.install();
    await open(page, drafted());
    await toDrafts(page);
    const li = await card(page, "LinkedIn");
    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 100);
    await li.getByRole("button", { name: "Copy LinkedIn draft", exact: true }).click();
    await expect(li.getByRole("button", { name: "Copied LinkedIn draft" })).toBeVisible();
    await page.clock.runFor(1500);
    await li.getByRole("button", { name: "Copied LinkedIn draft" }).click();
    await page.evaluate(() => navigator.clipboard.readText());
    await page.clock.runFor(1000);
    await expect(li.getByRole("button", { name: "Copied LinkedIn draft" })).toBeVisible();
    await page.clock.runFor(1100);
    await expect(li.getByRole("button", { name: "Copy LinkedIn draft", exact: true })).toBeVisible();
  });

  test("check again sends the body and shows new blocking issues", async ({ page }) => {
    const calls = await open(
      page,
      drafted({ "POST /api/lint": { hard: [{ id: "H2", message: "Contains an em dash." }], soft: [], passed: false } }),
    );
    await toDrafts(page);
    const li = await card(page, "LinkedIn");
    await li.getByRole("button", { name: "Check LinkedIn draft again" }).click();
    await expect(statusWith(li, "Checks updated.")).toBeVisible();
    await expect(li.getByText("Contains an em dash.")).toBeVisible();
    await expect(li.getByRole("region", { name: "Checks" })).toContainText("Needs a fix");
    await expect(tab(page, "LinkedIn")).toHaveAccessibleName(/^LinkedIn, needs a fix/);
    await expect(step(page, 2)).toContainText("0 of 3 pass checks");
    expect(bodies(calls, "POST /api/lint")).toEqual([
      { platform: "linkedin", body: DRAFT_RESULTS[0].body, length: "medium", reviewRequired: false },
    ]);
  });

  test("lint string issues ('ID: message') are parsed", async ({ page }) => {
    await open(page, drafted({ "POST /api/lint": { hard: ["H3: Engagement bait."], soft: ["plain warning"] } }));
    await toDrafts(page);
    const li = await card(page, "LinkedIn");
    await li.getByRole("button", { name: "Check LinkedIn draft again" }).click();
    await expect(li.getByText("Engagement bait.")).toBeVisible();
    await expect(li.getByText("plain warning")).toBeVisible();
  });

  test("make variants, compare, and use one", async ({ page }) => {
    const g = gate(VARIANTS_OK);
    const calls = await open(
      page,
      drafted({
        "POST /api/variants": g.handler,
        "PATCH /api/pick": { body: VARIANTS_OK.variants[1].body, lint: { hard: [], soft: [], passed: true } },
      }),
    );
    await toDrafts(page);
    const li = await card(page, "LinkedIn");
    await li.getByRole("button", { name: "Make variants" }).click();
    await expect(li.getByRole("button", { name: "Make variants" })).toBeDisabled();
    await expect(li.getByRole("button", { name: "Make variants" })).toHaveAttribute("aria-busy", "true");
    await expect(li.getByRole("button", { name: "Humanise" })).toBeDisabled();
    g.release();
    const variants = li.getByRole("region", { name: "Variants" });
    await expect(variants.getByRole("heading", { name: "Variants" })).toBeVisible();
    await expect(variants.getByText("Variant 1", { exact: true })).toBeVisible();
    await expect(variants.getByText("Your checklist ends too early.", { exact: true })).toBeVisible();
    await expect(variants.getByText("0 blocking issues · 1 warning")).toBeVisible();
    await expect(variants.getByText("Hook longer than 200 characters.")).toBeVisible();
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

    await variants.getByRole("button", { name: "Use variant 2 for LinkedIn" }).click();
    await expect(toast(page, "LinkedIn draft switched to variant 2.")).toBeVisible();
    await expect(variants.getByRole("button", { name: "Use variant 2 for LinkedIn" })).toHaveCount(0);
    await expect(variants.getByText("In use", { exact: true })).toHaveCount(1);
    await expect(variants.getByRole("button", { name: "Use variant 1 for LinkedIn" })).toBeEnabled();
    expect(bodies(calls, "PATCH /api/pick")).toEqual([{ date: DATE, platform: "linkedin", selected_variant_index: 2 }]);
    await expect(li.getByText(`Medium length · ${VARIANTS_OK.variants[1].body.length} characters · Variant 2`)).toBeVisible();
  });

  function variantServer(original: string) {
    const disk = { body: DRAFT_RESULTS[0].body, original, selected: null as number | null };
    const reply = () => ({
      ok: true,
      path: `daily/${DATE}/linkedin.md`,
      data: { status: "draft", lint: { hard: [], soft: [] } },
      body: disk.body,
    });
    const originalNow = () => (disk.selected === null ? disk.body : disk.original);
    const patch = (_route: Route, sent: unknown) => {
      const { body, selected_variant_index: index } = sent as { body?: string; selected_variant_index?: number };
      if (index !== undefined) {
        if (disk.selected === null) disk.original = disk.body;
        disk.selected = index;
        disk.body = VARIANTS_OK.variants[index - 1].body;
        return { ...reply(), original: originalNow() };
      } else if (body !== undefined) {
        disk.selected = null;
        disk.body = body.trim();
      }
      return reply();
    };
    const saved = () =>
      VARIANTS_OK.variants.map((v) => ({
        path: `daily/${DATE}/variants/linkedin-v${v.variant_index}.md`,
        variant_index: v.variant_index,
        selected: disk.selected === v.variant_index,
        data: { lint: { hard: [], soft: [] } },
        body: v.body,
      }));
    return { disk, patch, get: () => ({ ...reply(), rawBody: null, variants: saved(), original: originalNow() }) };
  }

  test("Use original brings back the edits made before the first variant was chosen", async ({ page }) => {
    const server = variantServer("");
    await open(page, drafted({ "POST /api/variants": { skipped: false, ...VARIANTS_OK }, "PATCH /api/pick": server.patch }));
    await toDrafts(page);
    const li = await card(page, "LinkedIn");
    await li.getByRole("button", { name: "Make variants" }).click();
    const variants = li.getByRole("region", { name: "Variants" });
    const box = li.getByRole("textbox", { name: "LinkedIn draft body" });

    await li.getByRole("button", { name: "Edit LinkedIn draft", exact: true }).click();
    await box.fill("My own words.");
    await variants.getByRole("button", { name: "Use variant 2 for LinkedIn" }).click();
    await expect(box).toHaveValue(VARIANTS_OK.variants[1].body);
    await variants.getByRole("button", { name: "Use variant 1 for LinkedIn" }).click();
    await expect(box).toHaveValue(VARIANTS_OK.variants[0].body);
    await variants.getByRole("button", { name: "Use original draft for LinkedIn" }).click();
    await expect(box).toHaveValue("My own words.");
    expect(server.disk.body).toBe("My own words.");

    await variants.getByRole("button", { name: "Use variant 2 for LinkedIn" }).click();
    await expect(box).toHaveValue(VARIANTS_OK.variants[1].body);
    await box.fill("Variant two, reworked.");
    await expect(variants.getByRole("button", { name: "Use original draft for LinkedIn" })).toHaveCount(0);
    await variants.getByRole("button", { name: "Use variant 1 for LinkedIn" }).click();
    await expect(box).toHaveValue(VARIANTS_OK.variants[0].body);
    await variants.getByRole("button", { name: "Use original draft for LinkedIn" }).click();
    await expect(box).toHaveValue("Variant two, reworked.");
    expect(server.disk.body).toBe("Variant two, reworked.");
  });

  test("Use original offers the model's own draft when a variant was chosen for you", async ({ page }) => {
    const server = variantServer("The draft before variants.");
    server.disk.selected = 1;
    server.disk.body = VARIANTS_OK.variants[0].body;
    const withSaved = DRAFT_RESULTS.map((r) => (r.platform === "linkedin" ? { ...r, body: server.disk.body, variants: 2 } : r));
    await open(page, {
      "POST /api/ideas": IDEAS_OK,
      "POST /api/pick": { ...PICK_OK, draftResults: withSaved },
      "GET /api/pick": server.get,
      "PATCH /api/pick": server.patch,
    });
    await toDrafts(page);
    const li = await card(page, "LinkedIn");
    await li.getByRole("button", { name: "Use original draft for LinkedIn" }).click();
    await expect(toast(page, "LinkedIn draft reverted to the original text.")).toBeVisible();
    await expect(li.getByRole("article").getByText("The draft before variants.", { exact: true })).toBeVisible();
    expect(server.disk.body).toBe("The draft before variants.");
  });

  test("the text box is read-only while a rewrite or a variant switch runs", async ({ page }) => {
    const lint = { hard: [], soft: [], passed: true };
    const regen = gate({ ok: true, length: "medium", body: "Regenerated text.", previousPath: null, lint });
    const human = gate({ skipped: false, keptNumbers: true, before: "Regenerated text.", rewrite: "Humanised text.", changes: [], lint });
    const swap = gate({ ok: true, path: `daily/${DATE}/linkedin.md`, data: { lint }, body: VARIANTS_OK.variants[1].body, original: "Humanised text." });
    await open(
      page,
      drafted({
        "POST /api/length": regen.handler,
        "POST /api/humanise": human.handler,
        "POST /api/variants": { skipped: false, ...VARIANTS_OK },
        "PATCH /api/pick": swap.handler,
      }),
    );
    await toDrafts(page);
    const li = await card(page, "LinkedIn");
    const box = li.getByRole("textbox", { name: "LinkedIn draft body" });
    await li.getByRole("button", { name: "Make variants" }).click();
    await li.getByRole("button", { name: "Edit LinkedIn draft", exact: true }).click();
    await expect(box).toBeEditable();
    const steps: Array<[string, () => void, string]> = [
      ["Regenerate", regen.release, "Regenerated text."],
      ["Humanise", human.release, "Humanised text."],
      ["Use variant 2 for LinkedIn", swap.release, VARIANTS_OK.variants[1].body],
    ];
    for (const [name, release, result] of steps) {
      const before = await box.inputValue();
      await li.getByRole("button", { name, exact: true }).click();
      await expect(box).not.toBeEditable();
      await box.focus();
      await page.keyboard.type("lost words");
      await expect(box).toBeFocused();
      await expect(box).toHaveValue(before);
      release();
      await expect(box).toHaveValue(result);
      await expect(box).toBeEditable();
    }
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
    const li = await card(page, "LinkedIn");
    await li.getByRole("button", { name: "Make variants" }).click();
    await expect(statusWith(li, "Variants are set to 1.")).toBeVisible();
    await li.getByRole("button", { name: "Make variants" }).click();
    await expect(statusWith(li, "No variants were returned.")).toBeVisible();
  });

  test("variant errors are shown in the card", async ({ page }) => {
    await open(page, drafted({ "POST /api/variants": fail(500, { error: "Could not make variants." }) }));
    await toDrafts(page);
    const li = await card(page, "LinkedIn");
    await li.getByRole("button", { name: "Make variants" }).click();
    await expect(alertWith(li, "Could not make variants.")).toBeVisible();
    await expect(li.getByRole("button", { name: "Try again" })).toBeVisible();
  });

  test("saved variants are loaded with GET /api/pick", async ({ page }) => {
    const withSaved = DRAFT_RESULTS.map((r) => (r.platform === "linkedin" ? { ...r, body: "Second hook\nbody two", variants: 2 } : r));
    await open(page, {
      "POST /api/ideas": IDEAS_OK,
      "POST /api/pick": { draftResults: withSaved },
      "GET /api/pick": {
        original: "First draft",
        variants: [
          { variant_index: 1, selected: false, body: "First hook\nbody one", data: { lint: { hard: [], soft: [] } } },
          { variant_index: 2, selected: true, body: "Second hook\nbody two", data: { lint: { hard: ["H1: Emoji."], soft: [] } } },
        ],
      },
    });
    await toDrafts(page);
    const li = await card(page, "LinkedIn");
    const variants = li.getByRole("region", { name: "Variants" });
    await expect(variants.getByRole("heading", { name: "Variants" })).toBeVisible();
    await expect(variants.getByText("Second hook", { exact: true })).toBeVisible();
    await expect(variants.getByText("1 blocking issue · 0 warnings")).toBeVisible();
    await expect(variants.getByText("In use", { exact: true })).toHaveCount(1);
    await expect(variants.getByRole("button", { name: "Use variant 2 for LinkedIn" })).toHaveCount(0);
    await expect(variants.getByRole("button", { name: "Use variant 1 for LinkedIn" })).toBeEnabled();
  });

  test("regenerate at a new length", async ({ page }) => {
    const g = gate({ length: "long", body: "A much longer body.", previousPath: `daily/${DATE}/versions/linkedin-1.md` });
    const calls = await open(
      page,
      drafted({ "POST /api/length": g.handler, "POST /api/lint": { hard: [], soft: [], passed: true } }),
    );
    await toDrafts(page);
    const li = await card(page, "LinkedIn");
    await li.getByLabel("Length to regenerate at").selectOption("long");
    await li.getByRole("button", { name: "Regenerate" }).click();
    await expect(li.getByRole("button", { name: "Regenerate" })).toBeDisabled();
    await expect(li.getByRole("button", { name: "Regenerate" })).toHaveAttribute("aria-busy", "true");
    g.release();
    await expect(toast(page, "LinkedIn draft regenerated at long length.")).toBeVisible();
    await expect(li.getByText(`Previous version kept at content/daily/${DATE}/versions/linkedin-1.md.`)).toBeVisible();
    await expect(li.getByText("A much longer body.", { exact: true })).toBeVisible();
    await expect(li.getByText("Long length · 19 characters")).toBeVisible();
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
    const li = await card(page, "LinkedIn");
    await li.getByRole("button", { name: "Regenerate" }).click();
    await expect(alertWith(li, "Length must be short, medium or long.")).toBeVisible();
  });

  test("humanise: rewrite, then the changes open in a dialog from the toast and from Compare", async ({ page }) => {
    const rewrite = "Most onboarding dies on day 8.\n\nWeek two is the real job.";
    const g = gate({ rewrite, changes: ["Removed a stock phrase."], keptNumbers: true, lint: { hard: [], soft: [], passed: true } });
    const calls = await open(page, drafted({ "POST /api/humanise": g.handler }));
    await toDrafts(page);
    const li = await card(page, "LinkedIn");
    const dialog = page.getByRole("dialog", { name: "Humanise changes" });
    await expect(li.getByRole("button", { name: /^Compare LinkedIn draft/ })).toHaveCount(0);
    await li.getByRole("button", { name: "Humanise", exact: true }).click();
    await expect(li.getByRole("button", { name: "Humanise", exact: true })).toBeDisabled();
    await expect(li.getByRole("button", { name: "Humanise", exact: true })).toHaveAttribute("aria-busy", "true");
    g.release();
    await expect(toast(page, "LinkedIn draft humanised.")).toBeVisible();
    await expect(li.getByText("Week two is the real job.", { exact: false }).first()).toBeVisible();
    await expect(dialog).toHaveCount(0);
    expect(bodies(calls, "POST /api/humanise")).toEqual([{ text: DRAFT_RESULTS[0].body, date: DATE, platform: "linkedin" }]);

    await toast(page, "LinkedIn draft humanised.").getByRole("button", { name: "See changes" }).focus();
    await page.keyboard.press("Enter");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("Removed a stock phrase.")).toBeVisible();
    await expect(dialog.getByRole("region", { name: "Line diff" })).toContainText("Removed: Week one is a tour. Week two is the job.");
    await expect(dialog.getByRole("region", { name: "Line diff" })).toContainText("Added: Week two is the real job.");
    await expect(dialog.getByRole("region", { name: "Before" })).toContainText("Week one is a tour.");
    await expect(dialog.getByRole("region", { name: "After" })).toContainText("Week two is the real job.");

    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(dialog).toHaveCount(0);
    await li.getByRole("button", { name: /^Compare LinkedIn draft/ }).click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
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
    const li = await card(page, "LinkedIn");
    const btn = li.getByRole("button", { name: "Humanise", exact: true });
    await btn.click();
    await expect(statusWith(li, "Humanise is off.")).toBeVisible();
    await btn.click();
    await expect(statusWith(li, "Humanise rewrite changed a number in the post, so the original draft was kept.")).toBeVisible();
    await btn.click();
    await expect(statusWith(li, "No rewrite was returned.")).toBeVisible();
    await btn.click();
    await expect(alertWith(li, "Humanise failed.")).toBeVisible();
    await expect(page.getByRole("dialog", { name: "Humanise changes" })).toHaveCount(0);
    await expect(li.getByRole("button", { name: /^Compare LinkedIn draft/ })).toHaveCount(0);
  });

  test("needs review, then mark as reviewed", async ({ page }) => {
    const calls = await open(page, drafted({ "PATCH /api/pick": { ok: true }, "POST /api/lint": { hard: [], soft: [] } }));
    await toDrafts(page);
    const li = await card(page, "LinkedIn");
    await expect(li.getByRole("checkbox", { name: "Mark as reviewed" })).toHaveCount(0);
    await needsReview(li).click();
    await expect(statusWith(li, "Marked as needing review.")).toBeVisible();
    await expect(li.getByText("Needs review", { exact: true })).toBeVisible();
    await expect(needsReview(li)).toBeChecked();
    await expect(tab(page, "LinkedIn")).toHaveAccessibleName(/^LinkedIn, needs review/);
    await li.getByRole("checkbox", { name: "Mark as reviewed" }).click();
    await expect(statusWith(li, "Marked as reviewed.")).toBeVisible();
    await expect(li.getByText("Reviewed", { exact: true })).toBeVisible();
    await expect(li.getByRole("checkbox", { name: "Mark as reviewed" })).toBeChecked();
    await expect(tab(page, "LinkedIn")).toHaveAccessibleName(/^LinkedIn, reviewed/);
    await needsReview(li).click();
    await expect(statusWith(li, "Review requirement cleared.")).toBeVisible();
    await expect(li.getByRole("checkbox", { name: "Mark as reviewed" })).toHaveCount(0);

    expect(bodies(calls, "PATCH /api/pick")).toEqual([
      { date: DATE, platform: "linkedin", review_required: true, status: "draft" },
      { date: DATE, platform: "linkedin", review_required: true, status: "reviewed" },
      { date: DATE, platform: "linkedin", review_required: false, status: "draft" },
    ]);
    expect(bodies(calls, "POST /api/lint").map((b) => (b as { reviewRequired: boolean }).reviewRequired)).toEqual([true, false]);
  });

  test("needs review flips at once while a slow PATCH is in flight", async ({ page }) => {
    const g = gate({ ok: true });
    const calls = await open(page, drafted({ "PATCH /api/pick": g.handler, "POST /api/lint": { hard: [], soft: [] } }));
    await toDrafts(page);
    const li = await card(page, "LinkedIn");
    const box = needsReview(li);
    await box.click();
    await expect(box).toBeChecked();
    await expect(box).toBeDisabled();
    await expect(li.getByText("Needs review", { exact: true })).toBeVisible();
    await expect(tab(page, "LinkedIn")).toHaveAccessibleName(/^LinkedIn, working/);
    await expect(statusWith(li, "Marked as needing review.")).toHaveCount(0);
    g.release();
    await expect(statusWith(li, "Marked as needing review.")).toBeVisible();
    await expect(box).toBeChecked();
    await expect(box).toBeEnabled();
    expect(bodies(calls, "PATCH /api/pick")).toEqual([{ date: DATE, platform: "linkedin", review_required: true, status: "draft" }]);
  });

  test("review change errors roll the box back and show the error", async ({ page }) => {
    const g = gate({ error: "Bad status." }, 400);
    const calls = await open(page, drafted({ "PATCH /api/pick": g.handler }));
    await toDrafts(page);
    const li = await card(page, "LinkedIn");
    const box = needsReview(li);
    await box.click();
    await expect(box).toBeChecked();
    g.release();
    await expect(alertWith(li.getByRole("region", { name: "Review" }), "Bad status.")).toBeVisible();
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
    const li = await card(page, "LinkedIn");
    await needsReview(li).click();
    await expect(statusWith(li, "Marked as needing review.")).toBeVisible();
    const reviewedBox = li.getByRole("checkbox", { name: "Mark as reviewed" });
    await reviewedBox.click();
    await expect(reviewedBox).toBeChecked();
    await expect(li.getByText("Reviewed", { exact: true })).toBeVisible();
    await expect.poll(() => n).toBe(2);
    release();
    await expect(alertWith(li, "Draft changed on disk.")).toBeVisible();
    await expect(reviewedBox).not.toBeChecked();
    await expect(li.getByText("Needs review", { exact: true })).toBeVisible();
    expect(bodies(calls, "PATCH /api/pick")).toEqual([
      { date: DATE, platform: "linkedin", review_required: true, status: "draft" },
      { date: DATE, platform: "linkedin", review_required: true, status: "reviewed" },
    ]);
  });

  test("Export post is disabled with the blocking issues as its description, and enabled on a clean draft", async ({ page }) => {
    const calls = await open(page, drafted({ "POST /api/export/post": { path: `exports/${DATE}-x.md` } }));
    await toDrafts(page);
    const ig = await card(page, "Instagram");
    const igExport = ig.getByRole("button", { name: "Export post" });
    await expect(igExport).toBeDisabled();
    await expect(igExport).toHaveAccessibleDescription("Contains an emoji.");
    await expect(ig.getByText("Export is off until the blocking checks pass.")).toBeVisible();
    await expect(ig.getByRole("button", { name: "Check Instagram draft again" })).toBeEnabled();

    const li = await card(page, "LinkedIn");
    const liExport = li.getByRole("button", { name: "Export post" });
    await expect(liExport).toBeEnabled();
    await expect(liExport).not.toHaveAttribute("aria-describedby");
    await expect(liExport).toHaveAccessibleDescription("");
    expect(bodies(calls, "POST /api/export/post")).toEqual([]);
  });

  test("a health claim can be overridden for the exact text shown, and editing the text turns the override off", async ({ page }) => {
    const claim = { id: "H4", message: 'Medical claim: "treats thyroid".' };
    const calls = await open(
      page,
      drafted({
        "POST /api/lint": { hard: [claim], soft: [], passed: false },
        "POST /api/export/post": { path: `daily/${DATE}/linkedin.md`, date: DATE, platform: "linkedin", markdown: "x" },
      }),
    );
    await toDrafts(page);
    const li = await card(page, "LinkedIn");
    await li.getByRole("button", { name: "Check LinkedIn draft again" }).click();
    const exportButton = li.getByRole("button", { name: "Export post" });
    const override = li.getByRole("checkbox", { name: "Override health claim block for this post" });
    await expect(exportButton).toBeDisabled();
    await override.check();
    await expect(exportButton).toBeEnabled();
    await li.getByRole("button", { name: "Edit LinkedIn draft", exact: true }).click();
    const box = li.getByRole("textbox", { name: "LinkedIn draft body" });
    const text = await box.inputValue();
    await box.fill("Different claim.");
    await expect(override).not.toBeChecked();
    await expect(exportButton).toBeDisabled();
    await box.fill(text);
    await override.check();
    await exportButton.click();
    await expect.poll(() => bodies(calls, "POST /api/export/post")).toEqual([{ date: DATE, channel: "linkedin", overrideHealthClaims: true }]);
  });

  test("Export post re-enables once a new check clears the blocking issues", async ({ page }) => {
    await open(page, drafted({ "POST /api/lint": { hard: [], soft: [], passed: true } }));
    await toDrafts(page);
    const ig = await card(page, "Instagram");
    await expect(ig.getByRole("button", { name: "Export post" })).toBeDisabled();
    await ig.getByRole("button", { name: "Check Instagram draft again" }).click();
    await expect(statusWith(ig, "Checks updated.")).toBeVisible();
    await expect(ig.getByRole("button", { name: "Export post" })).toBeEnabled();
    await expect(ig.getByText("Contains an emoji.")).toHaveCount(0);
    await expect(tab(page, "Instagram")).toHaveAccessibleName(/^Instagram, passed/);
    await expect(step(page, 2)).toContainText("2 of 3 pass checks");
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
    const li = await card(page, "LinkedIn");
    await li.getByRole("button", { name: "Export post" }).click();
    await expect(alertWith(li, "Fix hard lint failures first. Tick review first.")).toBeVisible();
    await expect(li.getByText("Exported", { exact: true })).toHaveCount(0);
    await expect(li.getByText("Not exported yet.")).toBeVisible();
    expect(bodies(calls, "POST /api/export/post")).toEqual([{ date: DATE, channel: "linkedin" }]);
  });

  test("export error without reasons falls back to the error text", async ({ page }) => {
    await open(page, drafted({ "POST /api/export/post": fail(500, { error: "Could not export the post." }) }));
    await toDrafts(page);
    const li = await card(page, "LinkedIn");
    await li.getByRole("button", { name: "Export post" }).click();
    await expect(alertWith(li, "Could not export the post.")).toBeVisible();
  });

  test("successful export shows the file path and Exported badge", async ({ page }) => {
    const g = gate({ path: `exports/${DATE}-linkedin.md`, date: DATE, platform: "linkedin", markdown: "x" });
    await open(page, drafted({ "POST /api/export/post": g.handler }));
    await toDrafts(page);
    const li = await card(page, "LinkedIn");
    await li.getByRole("button", { name: "Export post" }).click();
    await expect(li.getByRole("button", { name: "Export post" })).toBeDisabled();
    await expect(li.getByRole("button", { name: "Export post" })).toHaveAttribute("aria-busy", "true");
    g.release();
    await expect(toast(page, `LinkedIn post exported to content/exports/${DATE}-linkedin.md.`)).toBeVisible();
    const file = li.getByRole("region", { name: "File" });
    await expect(file.getByText("Exported", { exact: true })).toBeVisible();
    await expect(file.getByText(`content/exports/${DATE}-linkedin.md`, { exact: true })).toBeVisible();
    await expect(tab(page, "LinkedIn")).toHaveAccessibleName(/^LinkedIn, exported/);
  });

  test("edit rating is saved", async ({ page }) => {
    const calls = await open(page, drafted({ "PATCH /api/pick": { ok: true } }));
    await toDrafts(page);
    const li = await card(page, "LinkedIn");
    await expect(rating(li).getByRole("radio")).toHaveCount(5);
    await expect(rating(li).getByRole("radio", { checked: true })).toHaveCount(0);
    await pick(rating(li).getByRole("radio", { name: /^4 of 5/ }));
    await expect(statusWith(li, "Saved edit rating (4 of 5).")).toBeVisible();
    await expect(rating(li).getByRole("radio", { name: /^4 of 5/ })).toBeChecked();
    expect(bodies(calls, "PATCH /api/pick")).toEqual([{ date: DATE, platform: "linkedin", edit_rating: 4 }]);
  });

  test("all actions in a channel are disabled while one is running; other channels stay free", async ({ page }) => {
    const g = gate({ hard: [], soft: [] });
    await open(page, drafted({ "POST /api/lint": g.handler }));
    await toDrafts(page);
    const li = await card(page, "LinkedIn");
    await li.getByRole("button", { name: "Check LinkedIn draft again" }).click();
    await expect(li.getByRole("button", { name: "Check LinkedIn draft again" })).toBeDisabled();
    await expect(li.getByRole("button", { name: "Check LinkedIn draft again" })).toHaveAttribute("aria-busy", "true");
    for (const name of ["Humanise", "Make variants", "Regenerate", "Export post"]) {
      await expect(li.getByRole("button", { name, exact: true })).toBeDisabled();
    }
    await expect(needsReview(li)).toBeDisabled();
    for (const radio of await rating(li).getByRole("radio").all()) await expect(radio).toBeDisabled();
    await expect(tab(page, "LinkedIn")).toHaveAccessibleName(/^LinkedIn, working/);
    const ig = await card(page, "Instagram");
    await expect(ig.getByRole("button", { name: "Check Instagram draft again" })).toBeEnabled();
    g.release();
    await tab(page, "LinkedIn").click();
    await expect(li.getByRole("button", { name: "Check LinkedIn draft again" })).toBeEnabled();
    await expect(tab(page, "LinkedIn")).toHaveAccessibleName(/^LinkedIn, passed/);
  });
});
