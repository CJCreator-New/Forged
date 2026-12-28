import { expect as baseExpect, test, type Page, type Route } from "@playwright/test";
import { mockApi } from "./helpers";
import { DEFAULTS, railTable } from "./mocks/settings";

const expect = baseExpect.configure({ timeout: 15_000 });

const readiness = (page: Page) => page.getByRole("region", { name: "Studio readiness" });
const topicField = (page: Page) => page.getByRole("textbox", { name: "Today's topic" });
const startButton = (page: Page) => page.getByRole("button", { name: "Start today's post" });

async function setup(page: Page, opts: Parameters<typeof railTable>[0] = {}) {
  const calls = await mockApi(page, railTable(opts));
  return calls;
}

async function loaded(page: Page) {
  await expect(readiness(page)).toHaveAttribute("aria-busy", "false");
}

test.describe("home", () => {
  test("readiness tiles from the APIs", async ({ page }) => {
    await setup(page, { voice: true, weeks: ["2026-W49", "2026-W48", "2026-W47"], features: { ...DEFAULTS, theme: "warm-paper" } });
    await page.goto("/");
    await expect(page).toHaveTitle("Studio · Postline");
    await expect(page.getByRole("heading", { level: 1, name: "What will you post today?" })).toBeVisible();
    const tiles = readiness(page);
    await expect(tiles).toContainText(/Voice guide\s*Loaded\s*Shapes the tone of every draft\./);
    await expect(tiles).toContainText(/Saved weeks\s*3\s*Latest is 2026-W49\./);
    await expect(tiles).toContainText(/Carousel theme\s*Warm paper\s*Used for new carousel decks\./);
    await expect(tiles.getByRole("link", { name: "View voice guide" })).toHaveAttribute("href", "/voice");
    await expect(tiles.getByRole("link", { name: "Open Week" })).toHaveAttribute("href", "/week");
    await expect(tiles.getByRole("link", { name: "Change theme" })).toHaveAttribute("href", "/settings");
  });

  test("readiness tiles when voice is missing and APIs fail", async ({ page }) => {
    await mockApi(page, {
      "GET /api/voice": { exists: false },
      "GET /api/week": async (route: Route) => {
        await route.fulfill({ status: 500, json: {} });
      },
      "GET /api/features": async (route: Route) => {
        await route.fulfill({ status: 500, json: {} });
      },
    });
    await page.goto("/");
    const tiles = readiness(page);
    await expect(tiles).toContainText(/Voice guide\s*Not set\s*Drafts will not sound like you yet\./);
    await expect(tiles).toContainText(/Saved weeks\s*Unavailable\s*Could not load saved weeks\./);
    await expect(tiles).toContainText(/Carousel theme\s*Unavailable\s*Could not load settings\./);
    await expect(tiles.getByRole("link", { name: "Add writing samples" })).toHaveAttribute("href", "/voice");
    await expect(tiles.getByRole("link", { name: "Open Week" })).toHaveAttribute("href", "/week");
    await expect(tiles.getByRole("link", { name: "Open Settings" })).toHaveAttribute("href", "/settings");
    await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
    await expect(topicField(page)).toBeEditable();
    await expect(startButton(page)).toBeEnabled();
  });

  test("voice API down reads as Unavailable", async ({ page }) => {
    await mockApi(page, {
      ...railTable(),
      "GET /api/voice": async (route: Route) => {
        await route.abort();
      },
    });
    await page.goto("/");
    const tiles = readiness(page);
    await expect(tiles).toContainText(/Voice guide\s*Unavailable\s*Could not check the voice guide\./);
    await expect(tiles.getByRole("link", { name: "Open Voice" })).toHaveAttribute("href", "/voice");
    await expect(tiles).toContainText(/Saved weeks\s*2\s*Latest is 2026-W49\./);
  });

  test("readiness shows Checking… until status loads", async ({ page }) => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    await mockApi(page, {
      ...railTable(),
      "GET /api/voice": async () => {
        await gate;
        return { exists: true };
      },
    });
    await page.goto("/");
    const tiles = readiness(page);
    await expect(tiles).toHaveAttribute("aria-busy", "true");
    await expect(tiles.getByText("Checking…")).toHaveCount(3);
    await expect(tiles.getByRole("link")).toHaveCount(0);
    await expect(tiles.getByRole("heading", { level: 3 })).toHaveText(["Voice guide", "Saved weeks", "Carousel theme"]);
    release();
    await loaded(page);
    await expect(tiles).toContainText(/Voice guide\s*Loaded/);
    await expect(tiles.getByText("Checking…")).toHaveCount(0);
  });

  test("empty studio points to the next step and Check again reloads in place", async ({ page }) => {
    const state = { voice: false, weeks: [] as string[] };
    const calls = await mockApi(page, {
      ...railTable(),
      "GET /api/voice": () => ({ exists: state.voice }),
      "GET /api/week": () => ({ weeks: state.weeks }),
    });
    await page.goto("/");
    const tiles = readiness(page);
    await expect(tiles).toContainText(/Voice guide\s*Not set/);
    await expect(tiles).toContainText(/Saved weeks\s*0\s*No week planned yet\./);
    await expect(tiles.getByRole("link", { name: "Add writing samples" })).toHaveAttribute("href", "/voice");
    await expect(tiles.getByRole("link", { name: "Plan a week" })).toHaveAttribute("href", "/week");
    await expect(tiles.getByRole("status")).toHaveText("");

    state.voice = true;
    state.weeks = ["2026-W50"];
    const before = calls.length;
    const again = tiles.getByRole("button", { name: "Check again" });
    await again.click();
    await expect(tiles.getByRole("status")).toHaveText("Readiness checked. Voice guide: Loaded. Saved weeks: 1. Carousel theme: Clean light.");
    await expect(tiles).toContainText(/Voice guide\s*Loaded/);
    await expect(tiles).toContainText(/Saved weeks\s*1\s*Latest is 2026-W50\./);
    await expect(again).toBeFocused();
    expect(calls.slice(before).map((c) => c.key)).toEqual(["GET /api/voice", "GET /api/week", "GET /api/features"]);
  });

  test("workflow links", async ({ page }) => {
    await setup(page);
    await page.goto("/");
    const wf = page.getByRole("navigation", { name: "Workflow navigation" });
    const expected: [string, string][] = [
      ["Daily", "/daily"],
      ["Week", "/week"],
      ["Carousel", "/carousel"],
      ["Voice", "/voice"],
      ["Settings", "/settings"],
    ];
    await expect(wf.getByRole("link")).toHaveCount(expected.length);
    for (const [title, href] of expected) {
      await expect(wf.getByRole("link", { name: new RegExp(`^${title}`) })).toHaveAttribute("href", href);
    }
    await expect(page.getByRole("main").getByRole("link", { name: /New daily post/ })).toHaveCount(0);
    await wf.getByRole("link", { name: /^Week/ }).click();
    await expect(page).toHaveURL(/\/week$/);
  });

  test("quick-start with a topic opens daily with it encoded", async ({ page }) => {
    await setup(page);
    await page.goto("/");
    await loaded(page);
    await topicField(page).fill("  AI & ops: 2026?  ");
    await startButton(page).click();
    await expect(page).toHaveURL(/\/daily\?topic=AI%20%26%20ops%3A%202026%3F$/);
  });

  test("quick-start with an empty topic opens daily", async ({ page }) => {
    await setup(page);
    await page.goto("/");
    await loaded(page);
    await topicField(page).fill("   ");
    await startButton(page).click();
    await expect(page).toHaveURL(/\/daily$/);
  });
});
