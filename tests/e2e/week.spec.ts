import { expect, test, type Locator, type Page, type Route } from "@playwright/test";
import { mockApi, type ApiTable } from "./helpers";
import {
  BRIEF_DATA,
  CHANNELS,
  DATES,
  FIXED_NOW,
  NEXT_WEEK,
  PILLAR_BODY,
  PREV_WEEK,
  RANKED,
  WEEK,
  baseTable,
  emptyWeek,
  fullWeek,
  perfEntry,
  perfState,
  post,
  postBody,
  weekGet,
  withPillar,
  type Channel,
  type WeekStateFixture,
} from "./mocks/week";

type Calls = Awaited<ReturnType<typeof mockApi>>;

const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const CHANNEL_NAMES: Record<Channel, string> = { linkedin: "LinkedIn", instagram: "Instagram", facebook: "Facebook" };
const BAD_WEEK = "Week not recognised. Use the form 2026-W48.";
const GENERATE_ALL = "Generate pillar and 21 posts";

function gate() {
  let open!: () => void;
  const p = new Promise<void>((r) => (open = r));
  return { p, open };
}

const weekInput = (page: Page) => page.getByRole("textbox", { name: "Week, like 2026-W48" });
const goal = (page: Page) => page.getByLabel("Campaign goal");

async function expectWeek(page: Page, week: string) {
  await expect(weekInput(page)).toHaveValue(week);
  await expect(page.getByText(`For ${week}. The pillar draft and all 21 posts are written from this.`)).toBeVisible();
}

async function setup(page: Page, table: ApiTable): Promise<Calls> {
  await page.clock.setFixedTime(FIXED_NOW);
  const calls = await mockApi(page, table);
  await page.goto("/week");
  await expect(page.getByRole("heading", { name: "Campaign brief" })).toBeVisible();
  await expectWeek(page, WEEK);
  return calls;
}

function expectOnlyMocked(calls: Calls, table: ApiTable) {
  expect(calls.map((c) => c.key).filter((k) => !(k in table))).toEqual([]);
}

const bodiesOf = (calls: Calls, key: string) => calls.filter((c) => c.key === key).map((c) => c.body);

const tab = (page: Page, name: RegExp | string) => page.getByRole("tab", { name });
const scheduleTab = (page: Page) => tab(page, /^Schedule/);
const panelAlert = (page: Page) => page.getByRole("alert").filter({ hasText: /\S/ });
const toast = (page: Page, text: string) => page.getByRole("status").filter({ hasText: text });
const dayName = (date: string) => DAY_NAMES[DATES.indexOf(date)];
const postLabel = (date: string, channel: Channel) => `${dayName(date)} ${CHANNEL_NAMES[channel]} post`;
const dayTab = (page: Page, date: string) => page.getByRole("tab", { name: new RegExp(`^${dayName(date)},`) });

async function openDay(page: Page, date: string) {
  await scheduleTab(page).click();
  await dayTab(page, date).click();
  await expect(dayTab(page, date)).toHaveAttribute("aria-selected", "true");
}

function card(page: Page, date: string, channel: Channel): Locator {
  return page.getByRole("region", { name: postLabel(date, channel) });
}

async function openCard(page: Page, date: string, channel: Channel): Promise<Locator> {
  await openDay(page, date);
  return card(page, date, channel);
}

const action = (c: Locator, verb: string, date: string, channel: Channel) => c.getByRole("button", { name: `${verb} ${postLabel(date, channel)}` });
const rating = (c: Locator) => c.getByLabel("Edit rating");
const needsReview = (c: Locator) => c.getByLabel("Needs review before export");

test.describe("week planner: brief and generation", () => {
  test("loads the current ISO week from the clock, with empty brief and disabled actions", async ({ page }) => {
    const table = baseTable(emptyWeek());
    const calls = await setup(page, table);

    await expect(weekInput(page)).toHaveValue(WEEK);
    await expect(page.getByText("Nov 23 to Nov 29, 2026")).toBeVisible();
    await expect(scheduleTab(page)).toHaveText(/0\/21 posts/);
    await expect(page.getByRole("button", { name: "Export week" })).toBeDisabled();
    await expect(page.getByRole("button", { name: GENERATE_ALL })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Generate pillar only" })).toBeDisabled();
    await expect(page.getByLabel("Saved weeks")).toBeEnabled();
    await expect(page.getByLabel("Saved weeks").locator("option")).toHaveText(["Saved weeks", WEEK, PREV_WEEK]);

    await expect.poll(() => calls.map((c) => c.key)).toContain("GET /api/week");
    expect(calls.some((c) => c.key === "GET /api/perf")).toBe(false);
    expectOnlyMocked(calls, table);
  });

  test("loads the current week once, never asking for a week before it is known", async ({ page }) => {
    const urls: string[] = [];
    page.on("request", (req) => {
      const url = new URL(req.url());
      if (req.method() === "GET") urls.push(`${url.pathname}${url.search}`);
    });
    const calls = await setup(page, baseTable(emptyWeek()));
    await expect(page.getByLabel("Saved weeks")).toBeVisible();
    await expect.poll(() => calls.length).toBeGreaterThan(0);
    const count = (u: string) => urls.filter((x) => x === u).length;
    const navLoads = count("/api/voice");
    const states = count(`/api/week?week=${encodeURIComponent(WEEK)}`);
    expect(states).toBeGreaterThan(0);
    expect(urls.filter((u) => u.startsWith("/api/week?") && u !== `/api/week?week=${encodeURIComponent(WEEK)}`)).toEqual([]);
    expect(count("/api/week")).toBe(states + navLoads);
  });

  test("brief inputs and generation stay disabled until the week's saved brief loads", async ({ page }) => {
    const hold = gate();
    const serve = weekGet({ [WEEK]: withPillar() });
    await page.clock.setFixedTime(FIXED_NOW);
    const calls = await mockApi(page, {
      ...baseTable(withPillar()),
      "GET /api/week": async (route: Route) => {
        if (new URL(route.request().url()).searchParams.get("week")) await hold.p;
        return serve(route);
      },
    });
    await page.goto("/week");
    await expect(page.getByRole("heading", { name: "Campaign brief" })).toBeVisible();
    await expect(page.getByRole("tabpanel", { name: /^Brief/ })).toHaveAttribute("aria-busy", "true");
    await expect(page.getByText(`Loading ${WEEK}…`)).toBeVisible();
    await expect(goal(page)).toBeDisabled();
    await expect(page.getByLabel("Key points")).toBeDisabled();
    await expect(page.getByRole("button", { name: GENERATE_ALL })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Export week" })).toBeDisabled();
    await tab(page, "Pillar").click();
    await expect(page.getByRole("button", { name: "Generate 21 posts from pillar" })).toHaveCount(0);
    await tab(page, "Brief").click();
    hold.open();
    await expect(goal(page)).toBeEnabled();
    await expect(goal(page)).toHaveValue(BRIEF_DATA.goal);
    await expect(page.getByRole("button", { name: GENERATE_ALL })).toBeEnabled();
    await tab(page, "Pillar").click();
    await expect(page.getByRole("button", { name: "Generate 21 posts from pillar" })).toBeEnabled();
    expect(calls.some((c) => c.key === "POST /api/week")).toBe(false);
  });

  test("a saved brief pre-fills the form", async ({ page }) => {
    const table = baseTable(withPillar());
    await setup(page, table);
    await expect(goal(page)).toHaveValue(BRIEF_DATA.goal);
    await expect(page.getByLabel("Audience")).toHaveValue(BRIEF_DATA.audience);
    await expect(page.getByLabel("Topic or theme")).toHaveValue(BRIEF_DATA.topic);
    await expect(page.getByLabel("Angle")).toHaveValue(BRIEF_DATA.angle);
    await expect(page.getByLabel("Key points")).toHaveValue(BRIEF_DATA.key_points.join("\n"));
    await expect(page.getByLabel("Call to action")).toHaveValue(BRIEF_DATA.cta);
    await expect(page.getByLabel("Link")).toHaveValue(BRIEF_DATA.link);
    await page.getByText("Output options").click();
    await expect(page.getByLabel("Format")).toHaveValue("text");
    await expect(page.getByLabel("Length")).toHaveValue("medium");
    await expect(tab(page, "Brief")).toHaveAccessibleName("Brief saved");
    await expect(tab(page, "Pillar")).toHaveAccessibleName("Pillar saved");
    await expect(page.getByRole("button", { name: GENERATE_ALL })).toBeEnabled();
  });

  test("generate all: exact request body, loading state, then reload and success", async ({ page }) => {
    let generated = false;
    const hold = gate();
    const table: ApiTable = {
      ...baseTable(() => (generated ? fullWeek() : emptyWeek())),
      "POST /api/week": async () => {
        await hold.p;
        generated = true;
        return { ok: true, action: "all", posts: { total: 21, succeeded: 21, failed: 0, skipped: 0, failures: [] } };
      },
    };
    const calls = await setup(page, table);

    await goal(page).fill("  Help ops leaders  ");
    await page.getByLabel("Audience").fill("Ops managers");
    await page.getByLabel("Topic or theme").fill("AI Ops");
    await page.getByLabel("Angle").fill("Handoffs");
    await page.getByLabel("Key points").fill(" First point \n\n Second point ");
    await page.getByLabel("Call to action").fill("Where does it break?");
    await page.getByLabel("Link").fill("https://example.com");
    await page.getByText("Output options").click();
    await page.getByLabel("Format").selectOption("carousel");
    await page.getByLabel("Length").selectOption("long");
    await page.getByLabel("Require manual review before export").check();

    await page.getByRole("button", { name: GENERATE_ALL }).click();
    await expect(page.getByRole("button", { name: "Generating week…" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Generate pillar only" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Load week" })).toBeDisabled();
    await expect(page.getByText("Writing the pillar draft and 21 posts. This can take a few minutes.")).toBeVisible();
    hold.open();

    await expect(toast(page, "Pillar draft and 21 posts generated.")).toBeVisible();
    await expect(scheduleTab(page)).toHaveAttribute("aria-selected", "true");
    await expect(scheduleTab(page)).toHaveText(/0\/21 reviewed/);
    await expect(page.getByText("21 posts · 0 reviewed · 0 exported")).toBeVisible();
    await expect(page.locator("#week-panel-schedule")).toBeFocused();
    expect(bodiesOf(calls, "POST /api/week")).toEqual([
      {
        week: WEEK,
        action: "all",
        brief: {
          goal: "Help ops leaders",
          audience: "Ops managers",
          topic: "AI Ops",
          angle: "Handoffs",
          key_points: ["First point", "Second point"],
          cta: "Where does it break?",
          link: "https://example.com",
          format: "carousel",
          review_required: true,
        },
        format: "carousel",
        length: "long",
        reviewRequired: true,
      },
    ]);
    expectOnlyMocked(calls, table);
  });

  test("generate pillar only sends the minimal brief; posts-from-pillar sends no brief", async ({ page }) => {
    let state: WeekStateFixture = emptyWeek();
    const table: ApiTable = {
      ...baseTable(() => state),
      "POST /api/week": (_r: Route, body: unknown) => {
        const action = (body as { action: string }).action;
        state = action === "pillar" ? withPillar() : fullWeek();
        return action === "pillar"
          ? { ok: true, action }
          : { ok: true, action, total: 21, succeeded: 21, failed: 0, skipped: 0, failures: [] };
      },
    };
    const calls = await setup(page, table);

    await goal(page).fill("Goal only");
    await page.getByRole("button", { name: "Generate pillar only" }).click();
    await expect(toast(page, "Pillar draft generated and saved to pillar.md.")).toBeVisible();

    await expect(tab(page, "Pillar")).toHaveAttribute("aria-selected", "true");
    await expect(page.getByText(PILLAR_BODY)).toBeVisible();
    await page.getByRole("button", { name: "Generate 21 posts from pillar" }).click();
    await expect(toast(page, "21 posts generated from pillar.md.")).toBeVisible();
    await expect(scheduleTab(page)).toHaveAttribute("aria-selected", "true");

    expect(bodiesOf(calls, "POST /api/week")).toEqual([
      { week: WEEK, action: "pillar", brief: { goal: "Goal only", format: "text", review_required: false }, format: "text", length: "medium", reviewRequired: false },
      { week: WEEK, action: "posts", format: "text", length: "medium", reviewRequired: false },
    ]);
  });

  test("generation failure shows the API error and keeps the form", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(emptyWeek()),
      "POST /api/week": (route: Route) => route.fulfill({ status: 502, json: { error: "All models failed. Try again later." } }),
    };
    const calls = await setup(page, table);
    await goal(page).fill("Goal");
    await page.getByRole("button", { name: GENERATE_ALL }).click();
    await expect(panelAlert(page)).toHaveText("All models failed. Try again later.");
    await expect(goal(page)).toHaveValue("Goal");
    await expect(tab(page, "Brief")).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("button", { name: GENERATE_ALL })).toBeEnabled();

    await page.getByRole("button", { name: "Try again" }).click();
    await expect.poll(() => bodiesOf(calls, "POST /api/week").length).toBe(2);
    expect(bodiesOf(calls, "POST /api/week")[1]).toEqual(bodiesOf(calls, "POST /api/week")[0]);
    await expect(panelAlert(page)).toHaveText("All models failed. Try again later.");
  });

  const replaceDialog = (page: Page) => page.getByRole("dialog", { name: `Replace the pillar for ${WEEK}?` });
  const savedPillar = (updated: string) => ({ ...withPillar(), pillar: { ...withPillar().pillar!, data: { model: "openrouter:test/model:free", updated } } });
  const pillarResult = { week: WEEK, briefPath: `weeks/${WEEK}/brief.md`, pillarPath: `weeks/${WEEK}/pillar.md`, pillar: PILLAR_BODY, model: "test", attempts: [], notes: [] };
  const conflict = { error: `Pillar already exists for ${WEEK}. Confirm replace to overwrite it.` };
  const actionsSent = (calls: Calls) =>
    bodiesOf(calls, "POST /api/week").map((b) => {
      const { action, confirmReplace } = b as { action: string; confirmReplace?: boolean };
      return [action, confirmReplace];
    });

  for (const [button, sent] of [
    ["Generate pillar only", "pillar"],
    [GENERATE_ALL, "all"],
  ]) {
    test(`${button}: asks before replacing a saved pillar; cancel sends nothing`, async ({ page }) => {
      const table: ApiTable = {
        ...baseTable(withPillar()),
        "POST /api/week": (route: Route, body: unknown) =>
          (body as { confirmReplace?: boolean }).confirmReplace
            ? { ok: true, action: sent, week: WEEK, pillar: pillarResult, posts: { week: WEEK, total: 21, succeeded: 21, failed: 0, skipped: 0, failures: [], results: [] } }
            : route.fulfill({ status: 409, json: conflict }),
      };
      const calls = await setup(page, table);
      await expect(goal(page)).toHaveValue(BRIEF_DATA.goal);
      await page.getByRole("button", { name: button }).click();
      await expect(replaceDialog(page)).toContainText("kept as a backup");
      await replaceDialog(page).getByRole("button", { name: "Keep current pillar" }).click();
      await expect(replaceDialog(page)).toBeHidden();
      expect(actionsSent(calls)).toEqual([]);

      await page.getByRole("button", { name: button }).click();
      await replaceDialog(page).getByRole("button", { name: "Replace pillar" }).click();
      await expect(toast(page, "Pillar draft")).toBeVisible();
      await expect(replaceDialog(page)).toBeHidden();
      expect(actionsSent(calls)).toEqual([[sent, true]]);
    });
  }

  test("a pillar the screen did not know about: the 409 opens the same dialog, not an error", async ({ page }) => {
    let state: WeekStateFixture = emptyWeek();
    const table: ApiTable = {
      ...baseTable(() => state),
      "POST /api/week": (route: Route, body: unknown) => {
        state = withPillar();
        return (body as { confirmReplace?: boolean }).confirmReplace
          ? { ok: true, action: "pillar", week: WEEK, pillar: pillarResult }
          : route.fulfill({ status: 409, json: conflict });
      },
    };
    const calls = await setup(page, table);
    await goal(page).fill("New goal");
    await page.getByRole("button", { name: "Generate pillar only" }).click();
    await expect(replaceDialog(page)).toBeVisible();
    await expect(panelAlert(page)).toHaveCount(0);
    await replaceDialog(page).getByRole("button", { name: "Replace pillar" }).click();
    await expect(toast(page, "Pillar draft generated and saved to pillar.md.")).toBeVisible();
    expect(actionsSent(calls)).toEqual([["pillar", undefined], ["pillar", true]]);
    expect(bodiesOf(calls, "POST /api/week")[1]).toMatchObject({ brief: { goal: "New goal" } });
  });

  const noPosts = { week: WEEK, total: 21, succeeded: 0, failed: 21, skipped: 0, failures: [], results: [] };
  const failures: [string, number, Record<string, unknown>, string][] = [
    ["every post failed", 502, { ok: false, action: "all", error: "Failed to generate 21 of 21 posts.", week: WEEK, pillar: pillarResult, posts: noPosts }, "Failed to generate 21 of 21 posts."],
    ["some posts failed", 200, { ok: true, action: "all", week: WEEK, pillar: pillarResult, posts: { ...noPosts, succeeded: 20, failed: 1 } }, "Generated 20 of 21 posts. 1 failed."],
    ["the request broke after the pillar was saved", 500, { error: "Could not generate the week plan." }, "Could not generate the week plan."],
  ];
  for (const [name, status, reply, message] of failures) {
    test(`generate all, ${name}: shows the saved pillar and Try again runs posts only`, async ({ page }) => {
      let state: WeekStateFixture = savedPillar("2026-11-01T00:00:00.000Z");
      const table: ApiTable = {
        ...baseTable(() => state),
        "POST /api/week": (route: Route, body: unknown) => {
          if ((body as { action: string }).action === "posts") return route.fulfill({ status: 502, json: { ...noPosts, ok: false, action: "posts", error: "Posts failed again." } });
          state = savedPillar("2026-11-25T10:00:00.000Z");
          state.pillar!.body = "Fresh pillar text.";
          return route.fulfill({ status, json: reply });
        },
      };
      const calls = await setup(page, table);
      await expect(goal(page)).toHaveValue(BRIEF_DATA.goal);
      await page.getByRole("button", { name: GENERATE_ALL }).click();
      await replaceDialog(page).getByRole("button", { name: "Replace pillar" }).click();
      await expect(panelAlert(page)).toHaveText(message);

      await page.getByRole("button", { name: "Try again" }).click();
      await expect(panelAlert(page)).toHaveText("Posts failed again.");
      await page.getByRole("button", { name: "Try again" }).click();
      await expect.poll(() => actionsSent(calls)).toEqual([["all", true], ["posts", undefined], ["posts", undefined]]);
      await tab(page, "Pillar").click();
      await expect(page.getByText("Fresh pillar text.")).toBeVisible();
    });
  }

  test("generation failure without an error field falls back to a generic message", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(emptyWeek()),
      "POST /api/week": (route: Route) => route.fulfill({ status: 500, body: "oops" }),
    };
    await setup(page, table);
    await goal(page).fill("Goal");
    await page.getByRole("button", { name: GENERATE_ALL }).click();
    await expect(panelAlert(page)).toHaveText("Generation failed.");
  });

  test("a whitespace-only goal keeps generation disabled", async ({ page }) => {
    await setup(page, baseTable(emptyWeek()));
    await goal(page).fill("   ");
    await expect(page.getByRole("button", { name: GENERATE_ALL })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Generate pillar only" })).toBeDisabled();
    await page.getByLabel("Audience").focus();
    await expect(panelAlert(page)).toHaveText("Campaign goal is empty. Add one sentence to generate the week.");
    await expect(goal(page)).toHaveAttribute("aria-invalid", "true");
    await goal(page).fill("A goal");
    await expect(panelAlert(page)).toHaveCount(0);
    await expect(page.getByRole("button", { name: GENERATE_ALL })).toBeEnabled();
  });
});

test.describe("week planner: week selector", () => {
  test("Previous / Next / saved-week select / Load fetch the right week", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(emptyWeek()),
      "GET /api/week": weekGet({ [WEEK]: emptyWeek(), [PREV_WEEK]: withPillar(PREV_WEEK) }),
    };
    const calls = await setup(page, table);
    const weekGets = () =>
      calls.filter((c) => c.key === "GET /api/week").length;

    await page.getByRole("button", { name: "Previous week" }).click();
    await expectWeek(page, PREV_WEEK);
    await expect(goal(page)).toHaveValue(BRIEF_DATA.goal);
    await expect(page.getByText("Nov 16 to Nov 22, 2026")).toBeVisible();

    await page.getByRole("button", { name: "Next week" }).click();
    await page.getByRole("button", { name: "Next week" }).click();
    await expectWeek(page, NEXT_WEEK);
    await expect(goal(page)).toHaveValue("");

    await page.getByLabel("Saved weeks").selectOption(WEEK);
    await expectWeek(page, WEEK);
    await expect(page.getByLabel("Saved weeks")).toHaveValue("");

    const before = weekGets();
    await page.getByRole("button", { name: "Load week" }).click();
    await expect.poll(weekGets).toBeGreaterThan(before);
  });

  test("an invalid week shows a format error and does not navigate", async ({ page }) => {
    await setup(page, baseTable(emptyWeek()));
    await weekInput(page).fill("2026-48");
    await page.getByRole("button", { name: "Load week" }).click();
    await expect(panelAlert(page)).toHaveText(BAD_WEEK);
    await expect(weekInput(page)).toHaveAttribute("aria-invalid", "true");
    await expect(weekInput(page)).toHaveAccessibleDescription(BAD_WEEK);
    await expect(page.getByText(`For ${WEEK}. The pillar draft and all 21 posts are written from this.`)).toBeVisible();

    await weekInput(page).fill("2026-W54");
    await weekInput(page).press("Enter");
    await expect(panelAlert(page)).toHaveText(BAD_WEEK);

    await weekInput(page).fill(PREV_WEEK);
    await weekInput(page).press("Enter");
    await expectWeek(page, PREV_WEEK);
    await expect(panelAlert(page)).toHaveCount(0);
  });

  test("a failed week load shows the API error", async ({ page }) => {
    let fail = true;
    const table: ApiTable = {
      ...baseTable(emptyWeek()),
      "GET /api/week": async (route: Route) => {
        const w = new URL(route.request().url()).searchParams.get("week");
        if (!w) return { weeks: [] };
        if (!fail) return withPillar();
        return route.fulfill({ status: 400, json: { error: "Week folder is unreadable." } });
      },
    };
    await page.clock.setFixedTime(FIXED_NOW);
    await mockApi(page, table);
    await page.goto("/week");
    await expect(panelAlert(page)).toHaveText("Week folder is unreadable.");
    await expect(page.getByLabel("Saved weeks")).toBeDisabled();
    await expect(page.getByLabel("Saved weeks").locator("option")).toHaveText(["No saved weeks"]);

    fail = false;
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(goal(page)).toHaveValue(BRIEF_DATA.goal);
    await expect(panelAlert(page)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0);
  });
});

test.describe("week planner: pillar", () => {
  test("no pillar yet: empty state, and save stays disabled until there is text", async ({ page }) => {
    await setup(page, baseTable(emptyWeek()));
    await tab(page, "Pillar").click();
    await expect(page.getByText("No pillar draft for this week yet")).toBeVisible();
    await expect(page.getByRole("button", { name: "Generate 21 posts from pillar" })).toHaveCount(0);
    await page.getByRole("button", { name: "Write it yourself" }).click();
    const editor = page.getByLabel("Pillar draft text");
    await expect(editor).toBeFocused();
    await expect(editor).toHaveValue("");
    await expect(page.getByRole("button", { name: "Save pillar" })).toBeDisabled();
    await editor.fill("My own pillar.");
    await expect(page.getByRole("button", { name: "Save pillar" })).toBeEnabled();
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByText("No pillar draft for this week yet")).toBeVisible();
    await page.getByRole("button", { name: "Go to brief" }).click();
    await expect(tab(page, "Brief")).toHaveAttribute("aria-selected", "true");
  });

  test("edit and save pillar.md: PATCH body, status and reload", async ({ page }) => {
    let pillar = PILLAR_BODY;
    const table: ApiTable = {
      ...baseTable(() => ({ ...withPillar(), pillar: { ...withPillar().pillar!, body: pillar } })),
      "PATCH /api/week": (_r: Route, body: unknown) => {
        pillar = (body as { pillar: string }).pillar;
        return { ok: true };
      },
    };
    const calls = await setup(page, table);
    await tab(page, "Pillar").click();
    await expect(page.getByText(`content/weeks/${WEEK}/pillar.md`)).toBeVisible();
    await expect(page.getByText("openrouter:test/model:free")).toBeVisible();
    await expect(page.getByText(PILLAR_BODY)).toBeVisible();

    await page.getByRole("button", { name: "Edit pillar" }).click();
    const editor = page.getByLabel("Pillar draft text");
    await expect(editor).toHaveValue(PILLAR_BODY);
    await expect(editor).toBeFocused();

    await editor.fill("Edited pillar text.");
    await tab(page, "Brief").click();
    await tab(page, "Pillar").click();
    await expect(editor).toHaveValue("Edited pillar text.");
    await page.getByRole("button", { name: "Save pillar" }).click();
    await expect.poll(() => bodiesOf(calls, "PATCH /api/week").length).toBe(1);
    await expect.poll(() => calls.filter((c) => c.key === "GET /api/week").length).toBeGreaterThanOrEqual(3);
    await expect(toast(page, "Saved pillar.md.")).toBeVisible();
    expect(bodiesOf(calls, "PATCH /api/week")).toEqual([{ week: WEEK, pillar: "Edited pillar text." }]);
    await expect(editor).toHaveCount(0);
    await expect(page.getByText("Edited pillar text.")).toBeVisible();

    await page.getByRole("button", { name: "Edit pillar" }).click();
    await editor.fill("Second edit.");
    await page.getByRole("button", { name: "Save pillar" }).click();
    await expect.poll(() => bodiesOf(calls, "PATCH /api/week").length).toBe(2);
    expect(bodiesOf(calls, "PATCH /api/week")[1]).toEqual({ week: WEEK, pillar: "Second edit." });
  });

  test("typed brief survives saving the pillar and refills on explicit Load", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(withPillar()),
      "PATCH /api/week": { ok: true },
    };
    await setup(page, table);
    await goal(page).fill("Typed unsaved goal");
    await tab(page, "Pillar").click();
    await page.getByRole("button", { name: "Edit pillar" }).click();
    await page.getByLabel("Pillar draft text").fill("Updated pillar.");
    await page.getByRole("button", { name: "Save pillar" }).click();
    await expect(toast(page, "Saved pillar.md.")).toBeVisible();
    await tab(page, "Brief").click();
    await expect(goal(page)).toHaveValue("Typed unsaved goal");
    await page.getByRole("button", { name: "Load week" }).click();
    await expect(goal(page)).toHaveValue(BRIEF_DATA.goal);
  });

  test("pillar save failure shows the error", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(withPillar()),
      "PATCH /api/week": (route: Route) => route.fulfill({ status: 400, json: { error: "Pillar is too long." } }),
    };
    const calls = await setup(page, table);
    await tab(page, "Pillar").click();
    await page.getByRole("button", { name: "Edit pillar" }).click();
    await page.getByLabel("Pillar draft text").fill("Too long.");
    await page.getByRole("button", { name: "Save pillar" }).click();
    await expect(panelAlert(page)).toHaveText("Pillar is too long.");
    await expect(page.getByLabel("Pillar draft text")).toHaveValue("Too long.");
    await page.getByRole("button", { name: "Try again" }).click();
    await expect.poll(() => bodiesOf(calls, "PATCH /api/week")).toEqual([
      { week: WEEK, pillar: "Too long." },
      { week: WEEK, pillar: "Too long." },
    ]);
  });
});

test.describe("week planner: schedule and post cards", () => {
  test("empty schedule shows the empty state and links back to Brief", async ({ page }) => {
    await setup(page, baseTable(emptyWeek()));
    await scheduleTab(page).click();
    await expect(page.getByRole("heading", { name: "Schedule", exact: true })).toBeVisible();
    await expect(page.getByText(`No posts for ${WEEK} yet`)).toBeVisible();
    await expect(page.getByRole("tablist", { name: "Days of the week" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Export week" })).toBeDisabled();
    await page.getByRole("button", { name: "Go to brief" }).click();
    await expect(tab(page, "Brief")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#week-panel-brief")).toBeFocused();
  });

  test("a week with a missing slot shows an empty state for that slot only", async ({ page }) => {
    const state = fullWeek();
    state.days[2].posts = state.days[2].posts.filter((p) => p.platform !== "instagram");
    await setup(page, baseTable(state));
    await scheduleTab(page).click();
    await expect(scheduleTab(page)).toHaveText(/0\/20 reviewed/);
    await expect(dayTab(page, DATES[2])).toHaveAccessibleName("Wednesday, Nov 25: 0 of 2 reviewed");
    await expect(page.getByText("No Instagram post for Wednesday yet")).toBeVisible();
    await expect(card(page, DATES[2], "linkedin")).toBeVisible();
    await expect(card(page, DATES[2], "instagram")).toHaveCount(0);
    await expect(card(page, DATES[2], "facebook")).toBeVisible();
  });

  test("full week: 7 days in the overview, one day of cards at a time, with status, format, length and lint", async ({ page }) => {
    const longBody = "x".repeat(300);
    const state = fullWeek({
      [`${DATES[0]}|linkedin`]: { status: "reviewed" },
      [`${DATES[0]}|instagram`]: { status: "exported", format: "carousel", length: "short" },
      [`${DATES[0]}|facebook`]: { status: "rendered", lint: { hard: [{ id: "H2", message: "Em dash found." }], soft: [] } },
      [`${DATES[1]}|linkedin`]: { lint: { hard: [], soft: ["S1: AI-tell word", { id: "S3", message: "Two questions." }] } },
      [`${DATES[1]}|instagram`]: { status: "weird-value" },
    });
    state.days[2].posts[0].body = longBody;
    await setup(page, baseTable(state));
    await expect(scheduleTab(page)).toHaveText(/3\/21 reviewed/);
    await scheduleTab(page).click();
    await expect(page.getByText("21 posts · 3 reviewed · 1 exported")).toBeVisible();

    const days = page.getByRole("tablist", { name: "Days of the week" }).getByRole("tab");
    await expect(days).toHaveCount(7);
    await expect(dayTab(page, DATES[0])).toHaveAccessibleName("Monday, Nov 23: 3 of 3 reviewed, 1 blocked");
    await expect(dayTab(page, DATES[1])).toHaveAccessibleName("Tuesday, Nov 24: 0 of 3 reviewed");
    await expect(dayTab(page, DATES[0])).toContainText("LinkedInReviewed");
    await expect(dayTab(page, DATES[0])).toContainText("InstagramExported");
    await expect(dayTab(page, DATES[0])).toContainText("FacebookBlocked");
    await expect(dayTab(page, DATES[0])).toContainText(postBody(DATES[0], "linkedin"));

    for (const [i, heading] of ["Monday, Nov 23", "Tuesday, Nov 24", "Wednesday, Nov 25", "Thursday, Nov 26", "Friday, Nov 27", "Saturday, Nov 28", "Sunday, Nov 29"].entries()) {
      await days.nth(i).click();
      await expect(page.getByRole("heading", { name: heading })).toBeVisible();
      await expect(page.getByText(`Day ${i + 1} of 7 · ${DATES[i]}`)).toBeVisible();
      await expect(page.getByRole("button", { name: /^Regenerate / })).toHaveCount(3);
      for (const ch of CHANNELS) await expect(card(page, DATES[i], ch)).toBeVisible();
    }

    await openDay(page, DATES[0]);
    const li = card(page, DATES[0], "linkedin");
    await expect(li.getByText("Reviewed", { exact: true })).toBeVisible();
    await expect(li.getByRole("button", { name: /^Mark reviewed/ })).toHaveCount(0);
    await expect(li.getByText("Checks passed")).toBeVisible();
    await expect(li.getByText("Text · Medium ·")).toBeVisible();

    const ig = card(page, DATES[0], "instagram");
    await expect(ig.getByText("Exported", { exact: true })).toBeVisible();
    await expect(ig.getByText("Carousel · Short ·")).toBeVisible();

    const fb = card(page, DATES[0], "facebook");
    await expect(fb.getByText("Rendered", { exact: true })).toBeVisible();
    await expect(fb.getByText("Blocked", { exact: true })).toBeVisible();
    await expect(fb.getByText("1 blocking issue")).toBeVisible();
    await expect(fb.getByText("H2: Em dash found.")).toBeVisible();

    await openDay(page, DATES[1]);
    const warn = card(page, DATES[1], "linkedin");
    await expect(warn.getByText("Checks passed")).toBeVisible();
    await expect(warn.getByText("2 warnings")).toBeVisible();
    await expect(warn.getByText("S1: AI-tell word")).toBeVisible();
    await expect(warn.getByText("S3: Two questions.")).toBeVisible();

    const unknown = card(page, DATES[1], "instagram");
    await expect(unknown.getByText("Draft", { exact: true })).toBeVisible();
    await expect(action(unknown, "Mark reviewed:", DATES[1], "instagram")).toBeVisible();

    await openDay(page, DATES[2]);
    const long = card(page, DATES[2], "linkedin");
    await expect(long.getByText(longBody, { exact: true })).toBeVisible();
    await expect(long.getByText("300 characters")).toBeVisible();
    await expect(page.getByRole("button", { name: "Show full post" })).toHaveCount(0);
  });

  test("today is selected first; day tabs, arrow keys and the next-day button switch the detail", async ({ page }) => {
    await setup(page, baseTable(fullWeek()));
    await scheduleTab(page).click();
    await expect(dayTab(page, DATES[2])).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("heading", { name: "Wednesday, Nov 25" })).toBeVisible();
    await expect(page.getByRole("tabpanel", { name: /^Wednesday/ })).toBeVisible();

    await dayTab(page, DATES[2]).focus();
    await page.keyboard.press("ArrowDown");
    await expect(dayTab(page, DATES[3])).toBeFocused();
    await expect(dayTab(page, DATES[3])).toHaveAttribute("aria-selected", "true");
    await expect(dayTab(page, DATES[2])).toHaveAttribute("tabindex", "-1");
    await expect(page.getByRole("heading", { name: "Thursday, Nov 26" })).toBeVisible();
    await page.keyboard.press("End");
    await expect(dayTab(page, DATES[6])).toBeFocused();
    await expect(page.getByRole("button", { name: /^Next day/ })).toHaveCount(0);
    await page.keyboard.press("Home");
    await expect(dayTab(page, DATES[0])).toBeFocused();
    await expect(page.getByRole("button", { name: /^Previous day/ })).toHaveCount(0);

    await page.getByRole("button", { name: "Next day: Tuesday" }).click();
    await expect(dayTab(page, DATES[1])).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("heading", { name: "Tuesday, Nov 24" })).toBeFocused();
    await page.getByRole("button", { name: "Previous day: Monday" }).click();
    await expect(page.getByRole("heading", { name: "Monday, Nov 23" })).toBeFocused();

    await tab(page, "Brief").click();
    await scheduleTab(page).click();
    await expect(dayTab(page, DATES[0])).toHaveAttribute("aria-selected", "true");
  });

  test("regenerate one post: request body with note, reload, only that card changes", async ({ page }) => {
    let regenerated = false;
    const target = { date: DATES[3], channel: "instagram" as const };
    const table: ApiTable = {
      ...baseTable(() => fullWeek({}, regenerated ? { [`${target.date}|${target.channel}`]: "v2" } : {})),
      "POST /api/week/regenerate": () => {
        regenerated = true;
        return { ok: true };
      },
    };
    const calls = await setup(page, table);

    const c = await openCard(page, target.date, target.channel);
    await action(c, "Add note for", target.date, target.channel).click();
    await c.getByLabel("Note for the rewrite").fill("  shorter hook  ");
    await expect(action(c, "Hide note for", target.date, target.channel)).toHaveAttribute("aria-expanded", "true");
    await action(c, "Regenerate", target.date, target.channel).click();

    await expect(c.getByRole("status")).toHaveText("Post regenerated.");
    await expect(c.getByText(postBody(target.date, target.channel, "v2"))).toBeVisible();
    await expect(c.getByLabel("Note for the rewrite")).toHaveCount(0);
    expect(bodiesOf(calls, "POST /api/week/regenerate")).toEqual([
      { week: WEEK, date: target.date, channel: target.channel, feedback: "shorter hook" },
    ]);
    for (const date of DATES) {
      await openDay(page, date);
      for (const ch of CHANNELS) {
        const tag = date === target.date && ch === target.channel ? "v2" : "v1";
        await expect(card(page, date, ch).getByText(postBody(date, ch, tag), { exact: true })).toBeVisible();
      }
    }
    await expect(page.getByText(postBody(target.date, target.channel, "v1"))).toHaveCount(0);
  });

  test("regenerate without a note omits feedback; failure shows the card error", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      "POST /api/week/regenerate": (route: Route) => route.fulfill({ status: 500, json: { error: "Model timed out." } }),
    };
    const calls = await setup(page, table);
    const c = await openCard(page, DATES[0], "linkedin");
    await action(c, "Regenerate", DATES[0], "linkedin").click();
    await expect(c.getByRole("alert")).toHaveText("Model timed out.");
    expect(bodiesOf(calls, "POST /api/week/regenerate")).toEqual([{ week: WEEK, date: DATES[0], channel: "linkedin" }]);

    await openDay(page, DATES[1]);
    await openDay(page, DATES[0]);
    await expect(c.getByRole("alert")).toHaveText("Model timed out.");
    await action(c, "Try again:", DATES[0], "linkedin").click();
    await expect.poll(() => bodiesOf(calls, "POST /api/week/regenerate").length).toBe(2);
  });

  test("regenerate shows a busy state and disables the card's controls", async ({ page }) => {
    const hold = gate();
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      "POST /api/week/regenerate": async () => {
        await hold.p;
        return { ok: true };
      },
    };
    await setup(page, table);
    const c = await openCard(page, DATES[0], "linkedin");
    await action(c, "Regenerate", DATES[0], "linkedin").click();
    await expect(action(c, "Regenerating", DATES[0], "linkedin")).toBeDisabled();
    await expect(action(c, "Export", DATES[0], "linkedin")).toBeDisabled();
    await expect(rating(c)).toBeDisabled();
    await expect(needsReview(c)).toBeDisabled();
    await expect(action(card(page, DATES[0], "facebook"), "Regenerate", DATES[0], "facebook")).toBeEnabled();
    hold.open();
    await expect(c.getByRole("status")).toHaveText("Post regenerated.");
  });

  test("regenerate on a reviewed post explains it was kept and does not refetch", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      "POST /api/week/regenerate": () => ({ ok: true, result: { skipped: true, notes: ["skipped_reviewed"] } }),
    };
    const calls = await setup(page, table);
    const c = await openCard(page, DATES[0], "linkedin");
    const before = calls.filter((x) => x.key.startsWith("GET /api/week?")).length;
    await action(c, "Regenerate", DATES[0], "linkedin").click();
    await expect(c.getByRole("status")).toHaveText("Not regenerated: this post is already reviewed or exported, so it was kept as is.");
    expect(calls.filter((x) => x.key.startsWith("GET /api/week?")).length).toBe(before);
  });

  test("regenerate explains that a post changed meanwhile was kept, and shows the kept text", async ({ page }) => {
    let week = fullWeek();
    const table: ApiTable = {
      ...baseTable(() => week),
      "POST /api/week/regenerate": () => {
        week = fullWeek({}, { [`${DATES[0]}|linkedin`]: "edited elsewhere" });
        const { path, platform } = post(DATES[0], "linkedin");
        const kept = { passed: true, hard: [], soft: [], humanised: true, model: "test/model", attempts: [], notes: ["skipped_changed"], skipped: true };
        return { ok: true, result: { week: WEEK, date: DATES[0], platform, path, ...kept } };
      },
    };
    await setup(page, table);
    const c = await openCard(page, DATES[0], "linkedin");
    await action(c, "Regenerate", DATES[0], "linkedin").click();
    await expect(c.getByRole("status")).toHaveText("Not regenerated: this post changed while it was being rewritten, so your version was kept as it is.");
    await expect(c.getByText(postBody(DATES[0], "linkedin", "edited elsewhere"))).toBeVisible();
  });

  test("generating posts reports how many reviewed posts were kept", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      "POST /api/week": () => ({ ok: true, action: "posts", total: 21, succeeded: 19, failed: 0, skipped: 2, failures: [] }),
    };
    await setup(page, table);
    await tab(page, "Pillar").click();
    await page.getByRole("button", { name: "Generate 21 posts from pillar" }).click();
    await expect(toast(page, "19 posts generated from pillar.md. Kept 2 reviewed or exported post(s) unchanged.")).toBeVisible();
  });

  test("edit rating: sends 1-5 as numbers, clears, and shows the saved rating", async ({ page }) => {
    const target = { date: DATES[2], channel: "facebook" as const };
    const table: ApiTable = {
      ...baseTable(fullWeek({ [`${DATES[0]}|linkedin`]: { edit_rating: "light" } })),
      "PATCH /api/week": (_r: Route, body: unknown) => {
        const b = body as { date: string; channel: (typeof CHANNELS)[number]; edit_rating?: string | null };
        return { ok: true, post: { ...post(b.date, b.channel, { edit_rating: b.edit_rating ?? undefined }) } };
      },
    };
    const calls = await setup(page, table);

    await expect(rating(await openCard(page, DATES[0], "linkedin"))).toHaveValue("3");

    const c = await openCard(page, target.date, target.channel);
    const select = rating(c);
    await expect(select).toHaveValue("");
    await expect(select.locator("option")).toHaveText([
      "Not rated", "1 · Heavy rewrite", "2 · Major edits", "3 · Light edits", "4 · Minor tweak", "5 · Ready as-is",
    ]);

    await select.selectOption("4");
    await expect(c.getByRole("status")).toHaveText("Saved rating (4/5).");
    await expect(select).toHaveValue("4");
    await select.selectOption("3");
    await expect(c.getByRole("status")).toHaveText("Saved rating (3/5).");
    await select.selectOption("1");
    await expect(c.getByRole("status")).toHaveText("Saved rating (1/5).");
    await select.selectOption("");
    await expect(c.getByRole("status")).toHaveText("Cleared rating.");

    expect(bodiesOf(calls, "PATCH /api/week")).toEqual([
      { week: WEEK, date: target.date, channel: target.channel, edit_rating: 4 },
      { week: WEEK, date: target.date, channel: target.channel, edit_rating: 3 },
      { week: WEEK, date: target.date, channel: target.channel, edit_rating: 1 },
      { week: WEEK, date: target.date, channel: target.channel, edit_rating: null },
    ]);
  });

  test("mark reviewed and toggle review_required update the card", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      "PATCH /api/week": (_r: Route, body: unknown) => {
        const b = body as Record<string, unknown> & { date: string; channel: (typeof CHANNELS)[number] };
        const extra: Record<string, unknown> = {};
        if ("status" in b) extra.status = b.status;
        if ("review_required" in b) extra.review_required = b.review_required;
        return { ok: true, post: post(b.date, b.channel, extra) };
      },
    };
    const calls = await setup(page, table);
    const c = await openCard(page, DATES[4], "linkedin");
    await expect(dayTab(page, DATES[4])).toHaveAccessibleName("Friday, Nov 27: 0 of 3 reviewed");

    await action(c, "Mark reviewed:", DATES[4], "linkedin").click();
    await expect(c.getByRole("status")).toHaveText("Marked reviewed.");
    await expect(c.getByText("Reviewed", { exact: true })).toBeVisible();
    await expect(c.getByRole("button", { name: /^Mark reviewed/ })).toHaveCount(0);
    await expect(dayTab(page, DATES[4])).toHaveAccessibleName("Friday, Nov 27: 1 of 3 reviewed");
    await expect(scheduleTab(page)).toHaveText(/1\/21 reviewed/);

    await needsReview(c).click();
    await expect(c.getByRole("status")).toHaveText("Review required.");
    await expect(needsReview(c)).toBeChecked();
    await needsReview(c).click();
    await expect(c.getByRole("status")).toHaveText("Review optional.");

    expect(bodiesOf(calls, "PATCH /api/week")).toEqual([
      { week: WEEK, date: DATES[4], channel: "linkedin", status: "reviewed" },
      { week: WEEK, date: DATES[4], channel: "linkedin", review_required: true },
      { week: WEEK, date: DATES[4], channel: "linkedin", review_required: false },
    ]);
  });

  test("review_required flips at once while a slow PATCH is in flight", async ({ page }) => {
    const hold = gate();
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      "PATCH /api/week": async (_r: Route, body: unknown) => {
        await hold.p;
        const b = body as { date: string; channel: (typeof CHANNELS)[number]; review_required: boolean };
        return { ok: true, post: post(b.date, b.channel, { review_required: b.review_required }) };
      },
    };
    const calls = await setup(page, table);
    const c = await openCard(page, DATES[2], "instagram");
    const box = needsReview(c);

    await expect(box).not.toBeChecked();
    await box.click();
    await expect(box).toBeChecked();
    await expect(box).toBeDisabled();
    await expect(c.getByText("Needs review", { exact: true })).toBeVisible();
    await expect(c.getByRole("status")).toHaveText("");
    hold.open();
    await expect(c.getByRole("status")).toHaveText("Review required.");
    await expect(box).toBeChecked();
    await expect(box).toBeEnabled();
    expect(bodiesOf(calls, "PATCH /api/week")).toEqual([{ week: WEEK, date: DATES[2], channel: "instagram", review_required: true }]);
  });

  test("a failed review_required PATCH rolls the checkbox back and shows the error", async ({ page }) => {
    const hold = gate();
    const table: ApiTable = {
      ...baseTable(fullWeek({ [`${DATES[3]}|facebook`]: { review_required: true } })),
      "PATCH /api/week": async (route: Route) => {
        await hold.p;
        await route.fulfill({ status: 409, json: { error: "Post changed on disk." } });
      },
    };
    const calls = await setup(page, table);
    const c = await openCard(page, DATES[3], "facebook");
    const box = needsReview(c);

    await expect(box).toBeChecked();
    await box.click();
    await expect(box).not.toBeChecked();
    hold.open();
    await expect(c.getByRole("alert")).toHaveText("Post changed on disk.");
    await expect(box).toBeChecked();
    await expect(box).toBeEnabled();
    await expect(action(c, "Try again:", DATES[3], "facebook")).toBeVisible();
    expect(bodiesOf(calls, "PATCH /api/week")).toEqual([{ week: WEEK, date: DATES[3], channel: "facebook", review_required: false }]);
  });

  test("Export is disabled with the blocking issues as its description, and enabled on a clean card", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(
        fullWeek({ [`${DATES[1]}|facebook`]: { lint: { hard: [{ id: "H2", message: "Em dash found." }, "H1: Emoji found."], soft: ["S1: AI-tell word"] } } }),
      ),
      "POST /api/export/post": { ok: true, markdown: "# exported post\n" },
    };
    const calls = await setup(page, table);
    await openDay(page, DATES[1]);

    const bad = card(page, DATES[1], "facebook");
    const badExport = action(bad, "Export", DATES[1], "facebook");
    await expect(badExport).toBeDisabled();
    await expect(badExport).toHaveAccessibleDescription("2 blocking issues H2: Em dash found. H1: Emoji found.");
    await expect(action(bad, "Regenerate", DATES[1], "facebook")).toBeEnabled();

    const clean = card(page, DATES[1], "linkedin");
    const cleanExport = action(clean, "Export", DATES[1], "linkedin");
    await expect(cleanExport).toBeEnabled();
    await expect(cleanExport).not.toHaveAttribute("aria-describedby");
    await expect(cleanExport).toHaveAccessibleDescription("");
    expect(bodiesOf(calls, "POST /api/export/post")).toEqual([]);
  });

  test("post PATCH failure shows the card error", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      "PATCH /api/week": (route: Route) => route.fulfill({ status: 409, json: { error: "Post changed on disk." } }),
    };
    const calls = await setup(page, table);
    const c = await openCard(page, DATES[0], "linkedin");
    await action(c, "Mark reviewed:", DATES[0], "linkedin").click();
    await expect(c.getByRole("alert")).toHaveText("Post changed on disk.");
    await expect(c.getByRole("status")).toHaveText("");
    await action(c, "Try again:", DATES[0], "linkedin").click();
    await expect.poll(() => bodiesOf(calls, "PATCH /api/week")).toEqual([
      { week: WEEK, date: DATES[0], channel: "linkedin", status: "reviewed" },
      { week: WEEK, date: DATES[0], channel: "linkedin", status: "reviewed" },
    ]);
  });

  test("export one post: request body, markdown download, status becomes exported", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      "POST /api/export/post": { ok: true, markdown: "# exported post\n" },
    };
    const calls = await setup(page, table);
    const c = await openCard(page, DATES[5], "facebook");

    const download = page.waitForEvent("download");
    await action(c, "Export", DATES[5], "facebook").click();
    const d = await download;
    expect(d.suggestedFilename()).toBe(`${DATES[5]}-facebook.md`);
    await expect(toast(page, "Exported Saturday Facebook post as markdown.")).toBeVisible();
    await expect(c.getByText("Exported", { exact: true })).toBeVisible();
    await expect(dayTab(page, DATES[5])).toHaveAccessibleName("Saturday, Nov 28: 1 of 3 reviewed");
    expect(bodiesOf(calls, "POST /api/export/post")).toEqual([{ week: WEEK, date: DATES[5], channel: "facebook", scope: "week" }]);
  });

  test("blocked post export lists every reason", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      "POST /api/export/post": (route: Route) =>
        route.fulfill({ status: 422, json: { error: "Export blocked.", reasons: ["H1: Emoji found.", "Review required before export."] } }),
    };
    await setup(page, table);
    const c = await openCard(page, DATES[0], "instagram");
    await action(c, "Export", DATES[0], "instagram").click();
    await expect(c.getByRole("alert")).toHaveText("H1: Emoji found. Review required before export.");
    await expect(c.getByText("Draft", { exact: true })).toBeVisible();
  });

  test("copy puts the post and the pillar text on the clipboard", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const table = baseTable(fullWeek());
    const calls = await setup(page, table);
    const c = await openCard(page, DATES[1], "linkedin");
    await action(c, "Copy", DATES[1], "linkedin").click();
    await expect(toast(page, "Copied Tuesday LinkedIn post.")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(postBody(DATES[1], "linkedin"));

    await tab(page, "Pillar").click();
    await page.getByRole("button", { name: "Copy pillar" }).click();
    await expect(toast(page, "Copied pillar draft.")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(PILLAR_BODY);
    expectOnlyMocked(calls, table);
    expect(calls.filter((x) => !x.key.startsWith("GET "))).toEqual([]);
  });
});

test.describe("week planner: unreadable files", () => {
  test("names each broken file on the week and in performance, and the export toast counts it", async ({ page }) => {
    const path = `weeks/${WEEK}/days/${DATES[0]}/linkedin.md`;
    const unreadable = [{ path, error: "status: Invalid enum value. Expected 'draft' | 'reviewed' | 'exported', received 'banana'" }];
    const state = fullWeek();
    state.days[0].posts = state.days[0].posts.filter((p) => p.platform !== "linkedin");
    const table: ApiTable = {
      ...baseTable({ ...state, unreadable }, perfState({ unreadable })),
      [`POST /api/export/${WEEK}`]: (route: Route) =>
        route.fulfill({ status: 200, contentType: "application/zip", headers: { "X-Postline-Unreadable-Files": "1" }, body: Buffer.from("PK\u0003\u0004zip") }),
    };
    await setup(page, table);
    const notice = page.getByRole("note").filter({ hasText: `content/${path}` });
    await expect(notice).toHaveCount(1);
    await expect(notice).toContainText("1 file has an error. Fix it by hand");
    await expect(notice).toContainText("received 'banana'");
    await openDay(page, DATES[0]);
    await expect(card(page, DATES[0], "instagram")).toBeVisible();
    await tab(page, "Performance").click();
    await expect(notice).toHaveCount(2);
    await page.getByRole("button", { name: "Export week" }).click();
    await expect(toast(page, "Left out 1 file(s) that could not be read.")).toBeVisible();
  });
});

test.describe("week planner: ZIP export", () => {
  test("downloads <week>.zip and reports success", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      [`POST /api/export/${WEEK}`]: (route: Route) =>
        route.fulfill({ status: 200, contentType: "application/zip", body: Buffer.from("PK\u0003\u0004zip") }),
    };
    const calls = await setup(page, table);
    await expect(page.getByRole("button", { name: "Export week" })).toBeEnabled();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export week" }).click();
    expect((await download).suggestedFilename()).toBe(`${WEEK}.zip`);
    await expect(toast(page, `Downloaded ${WEEK}.zip.`)).toBeVisible();
    expect(calls.filter((c) => c.key === `POST /api/export/${WEEK}`)).toHaveLength(1);
  });

  test("exporting a week reloads its state so exported count updates", async ({ page }) => {
    let exported = false;
    const allExported = Object.fromEntries(DATES.flatMap((d) => CHANNELS.map((ch) => [`${d}|${ch}`, { status: "exported" }])));
    const table: ApiTable = {
      ...baseTable(() => (exported ? fullWeek(allExported) : fullWeek())),
      [`POST /api/export/${WEEK}`]: (route: Route) => {
        exported = true;
        return route.fulfill({ status: 200, contentType: "application/zip", body: Buffer.from("PK\u0003\u0004zip") });
      },
    };
    await setup(page, table);
    await scheduleTab(page).click();
    await expect(page.getByText("21 posts · 0 reviewed · 0 exported")).toBeVisible();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export week" }).click();
    expect((await download).suggestedFilename()).toBe(`${WEEK}.zip`);
    await expect(toast(page, `Downloaded ${WEEK}.zip.`)).toBeVisible();
    await expect(page.getByText("21 posts · 21 reviewed · 21 exported")).toBeVisible();
  });

  test("blocked ZIP export shows the reasons; error-only response shows the error", async ({ page }) => {
    let mode: "reasons" | "error" = "reasons";
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      [`POST /api/export/${WEEK}`]: (route: Route) =>
        route.fulfill(
          mode === "reasons"
            ? { status: 422, json: { reasons: ["2026-11-23 linkedin: H2 em dash.", "2026-11-24 facebook: review required."] } }
            : { status: 404, json: { error: "Week not found." } },
        ),
    };
    await setup(page, table);
    await page.getByRole("button", { name: "Export week" }).click();
    await expect(panelAlert(page)).toHaveText("2026-11-23 linkedin: H2 em dash. 2026-11-24 facebook: review required.");
    mode = "error";
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(panelAlert(page)).toHaveText("Week not found.");
  });

  test("shows a busy label while the ZIP is built", async ({ page }) => {
    const hold = gate();
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      [`POST /api/export/${WEEK}`]: async (route: Route) => {
        await hold.p;
        return route.fulfill({ status: 200, contentType: "application/zip", body: "PK" });
      },
    };
    await setup(page, table);
    await page.getByRole("button", { name: "Export week" }).click();
    await expect(page.getByRole("button", { name: "Exporting week…" })).toBeDisabled();
    await expect(page.getByRole("button", { name: GENERATE_ALL })).toBeDisabled();
    hold.open();
    await expect(page.getByRole("button", { name: "Export week" })).toBeEnabled();
  });
});

test.describe("week planner: performance panel", () => {
  const perfTab = (page: Page) => tab(page, "Performance");
  const resetButton = (page: Page) => page.getByRole("button", { name: "Reset log" });
  const reach = (page: Page, date: string, channel: Channel) => page.getByLabel(`Reach, ${dayName(date)} ${CHANNEL_NAMES[channel]}`);
  const followers = (page: Page, date: string, channel: Channel) => page.getByLabel(`Followers, ${dayName(date)} ${CHANNEL_NAMES[channel]}`);

  test("below threshold: count, remaining, progress, reset enabled", async ({ page }) => {
    const table = baseTable(fullWeek(), perfState({ loggedCount: 15 }));
    const calls = await setup(page, table);
    await perfTab(page).click();
    await expect(page.getByRole("heading", { name: "Performance loop" })).toBeVisible();
    await expect(page.getByText("15 of 20 posts logged")).toBeVisible();
    await expect(page.getByText("5 more logged posts needed before angle ranking turns on.")).toBeVisible();
    await expect(page.getByRole("progressbar", { name: "Performance loop progress" })).toHaveAttribute("aria-valuenow", "75");
    await expect(page.getByText("Ranking active")).toHaveCount(0);
    await expect(page.getByText("Ranking off")).toBeVisible();
    await expect(page.getByText("Not enough logged posts to rank angles")).toBeVisible();
    await expect(resetButton(page)).toBeEnabled();
    await expect.poll(() => calls.some((c) => c.key === "GET /api/perf")).toBe(true);
    expect(calls.find((c) => c.key === "GET /api/perf")).toBeTruthy();
  });

  test("one post short uses the singular; zero logged disables reset", async ({ page }) => {
    let logged = 19;
    const table: ApiTable = { ...baseTable(fullWeek()), "GET /api/perf": () => perfState({ loggedCount: logged }) };
    await setup(page, table);
    await perfTab(page).click();
    await expect(page.getByText("1 more logged post needed before angle ranking turns on.")).toBeVisible();
    logged = 0;
    await tab(page, "Brief").click();
    await perfTab(page).click();
    await expect(page.getByText("0 of 20 posts logged")).toBeVisible();
    await expect(resetButton(page)).toBeDisabled();
  });

  test("ranked state lists angles in order with reasons, reach and counts", async ({ page }) => {
    await setup(page, baseTable(fullWeek(), perfState({ active: true, loggedCount: 24, ranked: RANKED })));
    await perfTab(page).click();
    await expect(page.getByText("Ranking active")).toBeVisible();
    await expect(page.getByText("Angle ranking is active based on your logged reach and edit ratings.")).toBeVisible();
    await expect(page.getByRole("progressbar", { name: "Performance loop progress" })).toHaveAttribute("aria-valuenow", "100");
    await expect(page.getByRole("heading", { name: "Ranked angle insights" })).toBeVisible();
    const items = page.getByRole("listitem").filter({ hasText: "avg reach" });
    await expect(items).toHaveCount(2);
    await expect(items.nth(0)).toContainText("#1 AI Ops (carousel)");
    await expect(items.nth(0)).toContainText(RANKED[0].reason);
    await expect(items.nth(0)).toContainText("1,200 avg reach");
    await expect(items.nth(0)).toContainText("4 posts");
    await expect(items.nth(1)).toContainText("#2 HR (text)");
    await expect(items.nth(1)).toContainText("640 avg reach");
  });

  test("active with no qualifying group shows the min-group note", async ({ page }) => {
    await setup(page, baseTable(fullWeek(), perfState({ active: true, loggedCount: 20, ranked: [] })));
    await perfTab(page).click();
    await expect(page.getByText("No topic + format pair has at least 3 logged posts yet.")).toBeVisible();
  });

  test("loop switched off in settings", async ({ page }) => {
    await setup(page, baseTable(fullWeek(), perfState({ enabled: false, loggedCount: 3 })));
    await perfTab(page).click();
    await expect(page.getByText("Performance loop is turned off in Settings.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Open Settings" })).toHaveAttribute("href", "/settings");
    await expect(page.getByRole("heading", { name: "Ranked angle insights" })).toHaveCount(0);
  });

  test("endpoint unavailable: explanation, retry, no logging controls", async ({ page }) => {
    let down = true;
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      "GET /api/perf": (route: Route) => (down ? route.fulfill({ status: 500, json: { error: "boom" } }) : perfState({ loggedCount: 4 })),
    };
    await setup(page, table);
    await perfTab(page).click();
    await expect(panelAlert(page)).toHaveText("Could not load the performance log from /api/perf. Week planning still works. Check that the app is running, then try again.");
    await expect(page.getByRole("button", { name: "Save reach" })).toHaveCount(0);
    await expect(page.getByText("Log a post from outside this week")).toHaveCount(0);
    await expect(resetButton(page)).toBeDisabled();
    down = false;
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByText("4 of 20 posts logged")).toBeVisible();
    await expect(panelAlert(page)).toHaveCount(0);
  });

  test("reset: confirm, DELETE, refetch, success status", async ({ page }) => {
    let logged = 7;
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      "GET /api/perf": () => perfState({ loggedCount: logged }),
      "DELETE /api/perf": () => {
        logged = 0;
        return { ok: true, entries: [] };
      },
    };
    const calls = await setup(page, table);
    await perfTab(page).click();
    await expect(page.getByText("7 of 20 posts logged")).toBeVisible();
    await resetButton(page).click();
    const dialog = page.getByRole("dialog", { name: "Reset the performance log?" });
    await expect(dialog).toContainText("7 logged posts");
    await dialog.getByRole("button", { name: "Keep log" }).click();
    await expect(dialog).toBeHidden();
    expect(calls.filter((c) => c.key === "DELETE /api/perf")).toHaveLength(0);

    await resetButton(page).click();
    await dialog.getByRole("button", { name: "Reset log" }).click();
    await expect(toast(page, "Performance log reset.")).toBeVisible();
    await expect(page.getByText("0 of 20 posts logged")).toBeVisible();
    expect(calls.filter((c) => c.key === "DELETE /api/perf")).toHaveLength(1);
  });

  test("reset failure shows the error", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(fullWeek(), perfState({ loggedCount: 3 })),
      "DELETE /api/perf": (route: Route) => route.fulfill({ status: 500, json: { error: "Log is locked." } }),
    };
    await setup(page, table);
    await perfTab(page).click();
    await resetButton(page).click();
    await page.getByRole("dialog").getByRole("button", { name: "Reset log" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Log is locked." })).toBeVisible();
    await expect(page.getByText("3 of 20 posts logged")).toBeVisible();
  });

  test("logging reach for posts in the table sends the strict payload per changed row", async ({ page }) => {
    let entries: unknown[] = [perfEntry(DATES[0], "linkedin", { reach: 900, followers: 500 })];
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      "GET /api/perf": () => ({ ...perfState({ loggedCount: entries.length + 1 }), entries }),
      "POST /api/perf": (_r: Route, body: unknown) => {
        entries = [...entries, body];
        return { ok: true };
      },
    };
    const calls = await setup(page, table);
    await perfTab(page).click();

    const region = page.getByRole("region", { name: `Reach and followers by post, ${WEEK}` });
    await expect(region.getByRole("spinbutton", { name: /^Reach, / })).toHaveCount(21);
    await expect(region.getByRole("rowheader", { name: "Tuesday, Nov 24" })).toBeVisible();
    await expect(region.getByRole("row").filter({ hasText: "Logged" })).toHaveCount(1);
    await expect(reach(page, DATES[0], "linkedin")).toHaveValue("900");
    await expect(reach(page, DATES[0], "linkedin")).toHaveAttribute("inputmode", "numeric");
    await expect(page.getByRole("button", { name: "Save reach" })).toBeDisabled();
    await expect(page.getByLabel("Topic")).toBeHidden();

    await reach(page, DATES[1], "instagram").fill("1200");
    await followers(page, DATES[1], "instagram").fill("540");
    await expect(page.getByText("1 row changed, not saved yet.")).toBeVisible();
    await page.getByRole("button", { name: "Save reach" }).click();

    await expect(toast(page, "Saved reach for 1 post.")).toBeVisible();
    await expect(page.getByText("3 of 20 posts logged")).toBeVisible();
    await expect(reach(page, DATES[1], "instagram")).toHaveValue("1200");
    await expect(region.getByRole("row").filter({ hasText: "Logged" })).toHaveCount(2);
    await expect(page.getByRole("button", { name: "Save reach" })).toBeDisabled();
    for (const dead of ["Likes", "Comments", "Shares"]) await expect(page.getByLabel(dead)).toHaveCount(0);
    expect(bodiesOf(calls, "POST /api/perf")).toEqual([
      { post_id: `${WEEK}-${DATES[1]}-instagram`, date: DATES[1], platform: "instagram", topic: "AI Ops", format: "text", reach: 1200, followers: 540 },
    ]);
  });

  test("clearing a logged reach sends null instead of omitting it", async ({ page }) => {
    const entries = [perfEntry(DATES[0], "linkedin", { reach: 900, followers: 500 })];
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      "GET /api/perf": () => ({ ...perfState({ loggedCount: 1 }), entries }),
      "POST /api/perf": { ok: true },
    };
    const calls = await setup(page, table);
    await perfTab(page).click();
    await reach(page, DATES[0], "linkedin").fill("");
    await expect(page.getByText("1 row changed, not saved yet.")).toBeVisible();
    await page.getByRole("button", { name: "Save reach" }).click();
    await expect(toast(page, "Saved reach for 1 post.")).toBeVisible();
    expect(bodiesOf(calls, "POST /api/perf")).toEqual([
      { post_id: `${WEEK}-${DATES[0]}-linkedin`, date: DATES[0], platform: "linkedin", topic: "AI Ops", format: "text", reach: null, followers: 500 },
    ]);
  });

  test("saved reach shows after save and after reload, and clearing it sticks", async ({ page }) => {
    const rows = DATES.flatMap((date) => CHANNELS.map((ch) => perfEntry(date, ch)));
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      "GET /api/perf": () => ({ ...perfState({ loggedCount: rows.filter((r) => r.reach !== null).length }), entries: rows }),
      "POST /api/perf": (_r: Route, body: unknown) => {
        const sent = body as { post_id: string };
        const row = rows.find((r) => r.post_id === sent.post_id);
        if (row) Object.assign(row, body);
        return { ok: true, entry: row ?? sent, entries: rows };
      },
    };
    await setup(page, table);
    await perfTab(page).click();
    const badge = page.getByRole("region", { name: `Reach and followers by post, ${WEEK}` }).getByRole("row").filter({ hasText: "Logged" });
    const field = reach(page, DATES[0], "linkedin");
    await field.fill("500");
    await page.getByRole("button", { name: "Save reach" }).click();
    await expect(toast(page, "Saved reach for 1 post.")).toBeVisible();
    await expect(field).toHaveValue("500");
    await expect(badge).toHaveCount(1);

    await page.reload();
    await perfTab(page).click();
    await expect(field).toHaveValue("500");
    await field.fill("");
    await page.getByRole("button", { name: "Save reach" }).click();
    await expect(toast(page, "Saved reach for 1 post.")).toBeVisible();
    await expect(badge).toHaveCount(0);

    await page.reload();
    await perfTab(page).click();
    await expect(page.getByText("0 of 20 posts logged")).toBeVisible();
    await expect(field).toHaveValue("");
  });

  test("manual entry uses today's date from the clock and the manual fields", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(emptyWeek()),
      "POST /api/perf": { ok: true },
    };
    const calls = await setup(page, table);
    await perfTab(page).click();
    await expect(page.getByRole("region", { name: `Reach and followers by post, ${WEEK}` })).toHaveCount(0);
    await expect(page.getByText("This week has no posts yet. You can still log a post from another day below.")).toBeVisible();
    await expect(page.getByLabel("Date")).toHaveValue("2026-11-25");
    await page.getByLabel("Channel").selectOption("facebook");
    await page.getByLabel("Format").selectOption("carousel");
    await page.getByLabel("Topic").fill("  HR  ");
    await page.getByLabel("Reach", { exact: true }).fill("300");
    await page.getByRole("button", { name: "Save entry" }).click();
    await expect(toast(page, "Saved reach for 1 post.")).toBeVisible();
    await expect(page.getByLabel("Reach", { exact: true })).toHaveValue("");
    expect(bodiesOf(calls, "POST /api/perf")).toEqual([
      { post_id: "2026-11-25-facebook", date: "2026-11-25", platform: "facebook", topic: "HR", format: "carousel", reach: 300 },
    ]);
    await page.getByText("Log a post from outside this week").click();
    await expect(page.getByLabel("Reach", { exact: true })).toBeHidden();
  });

  test("reach save failure shows the API error", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      "POST /api/perf": (route: Route) => route.fulfill({ status: 400, json: { error: "Reach must be a number." } }),
    };
    const calls = await setup(page, table);
    await perfTab(page).click();
    await reach(page, DATES[0], "linkedin").fill("12");
    await page.getByRole("button", { name: "Save reach" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Reach must be a number." })).toBeVisible();
    await expect(page.getByText("LinkedIn not saved. Reach must be a number.")).toBeVisible();
    await expect(reach(page, DATES[0], "linkedin")).toHaveValue("12");
    await expect(reach(page, DATES[0], "linkedin")).toHaveAttribute("aria-invalid", "true");
    await page.getByRole("button", { name: "Try again" }).click();
    await expect.poll(() => bodiesOf(calls, "POST /api/perf").length).toBe(2);

    await page.getByText("Log a post from outside this week").click();
    await page.getByRole("button", { name: "Save entry" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Reach must be a number." })).toHaveCount(2);
  });

  test("saving a rating on the schedule refreshes perf when the panel is opened", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      "PATCH /api/week": (_r: Route, body: unknown) => {
        const b = body as { date: string; channel: (typeof CHANNELS)[number] };
        return { ok: true, post: post(b.date, b.channel, { edit_rating: "as-is" }) };
      },
    };
    const calls = await setup(page, table);
    const c = await openCard(page, DATES[0], "linkedin");
    await rating(c).selectOption("5");
    await expect(c.getByRole("status")).toHaveText("Saved rating (5/5).");
    await perfTab(page).click();
    await expect.poll(() => calls.filter((x) => x.key === "GET /api/perf").length).toBeGreaterThan(0);
    await expect(page.getByText("0 of 20 posts logged")).toBeVisible();
  });
});

test.describe("week planner: local dates", () => {
  test.use({ timezoneId: "Asia/Kolkata" });

  test("manual entry date is the local day, not the UTC day, just after midnight in India", async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-11-25T20:00:00Z"));
    await mockApi(page, baseTable(emptyWeek()));
    await page.goto("/week");
    await expect(page.getByRole("heading", { name: "Campaign brief" })).toBeVisible();
    await expect(weekInput(page)).toHaveValue(WEEK);
    await tab(page, "Performance").click();
    await expect(page.getByLabel("Date")).toHaveValue("2026-11-26");
  });
});

test.describe("week planner: tabs and keyboard", () => {
  test("arrow keys, Home and End move selection and focus; only the active tab is tabbable", async ({ page }) => {
    await setup(page, baseTable(emptyWeek()));
    const tabs = page.getByRole("tablist", { name: "Week sections" }).getByRole("tab");
    await expect(tabs).toHaveText(["Brief", "Pillar", "Schedule0/21 posts", "Performance"]);

    const expectActive = async (name: RegExp, id: string) => {
      const t = tab(page, name);
      await expect(t).toHaveAttribute("aria-selected", "true");
      await expect(t).toHaveAttribute("tabindex", "0");
      await expect(t).toBeFocused();
      await expect(t).toHaveAttribute("aria-controls", `week-panel-${id}`);
      await expect(page.locator(`#week-panel-${id}`)).toHaveAttribute("role", "tabpanel");
      await expect(page.getByRole("tab", { selected: false })).toHaveCount(3);
      for (const other of await page.getByRole("tab", { selected: false }).all()) {
        await expect(other).toHaveAttribute("tabindex", "-1");
      }
    };

    await tab(page, "Brief").focus();
    await page.keyboard.press("ArrowRight");
    await expectActive(/^Pillar/, "pillar");
    await page.keyboard.press("ArrowRight");
    await expectActive(/^Schedule/, "schedule");
    await page.keyboard.press("ArrowRight");
    await expectActive(/^Performance/, "performance");
    await page.keyboard.press("ArrowRight");
    await expectActive(/^Brief/, "brief");
    await page.keyboard.press("ArrowLeft");
    await expectActive(/^Performance/, "performance");
    await page.keyboard.press("Home");
    await expectActive(/^Brief/, "brief");
    await page.keyboard.press("End");
    await expectActive(/^Performance/, "performance");
    await page.keyboard.press("ArrowUp");
    await expectActive(/^Performance/, "performance");

    await expect(page.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", "week-tab-performance");
  });

  test("Tab from the tablist moves into the panel, not to the next tab", async ({ page }) => {
    await setup(page, baseTable(emptyWeek()));
    await tab(page, "Brief").focus();
    await page.keyboard.press("Tab");
    await expect(tab(page, "Pillar")).not.toBeFocused();
    await expect(page.locator("#week-panel-brief")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(goal(page)).toBeFocused();
  });
});
