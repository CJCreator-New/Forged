import { expect as baseExpect, test, type Page, type Route } from "@playwright/test";
import { mockApi } from "./helpers";
import { DEFAULTS, railTable } from "./mocks/settings";

const expect = baseExpect.configure({ timeout: 15_000 });

async function setup(page: Page, opts: Parameters<typeof railTable>[0] = {}) {
  const calls = await mockApi(page, railTable(opts));
  return calls;
}

test.describe("home", () => {
  test("overview with readiness cards from the APIs", async ({ page }) => {
    await setup(page, { voice: true, weeks: ["2026-W49", "2026-W48", "2026-W47"], features: { ...DEFAULTS, theme: "warm-paper" } });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Studio Overview" })).toBeVisible();
    const cards = page.getByRole("region", { name: "Studio readiness" });
    await expect(cards).toContainText(/Voice Profile\s*voice\.md\s*Active across drafts/);
    await expect(cards).toContainText(/Saved Weeks\s*3/);
    await expect(cards).toContainText(/Carousel Theme\s*warm paper/i);
  });

  test("readiness cards when voice is missing and APIs fail", async ({ page }) => {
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
    const cards = page.getByRole("region", { name: "Studio readiness" });
    await expect(cards).toContainText(/Voice Profile\s*Not set\s*Add 3–5 samples in Voice/);
    await expect(cards).toContainText(/Saved Weeks\s*—/);
    await expect(cards).toContainText(/Carousel Theme\s*clean light/i);
  });

  test("voice API down reads as Unavailable", async ({ page }) => {
    await mockApi(page, {
      ...railTable(),
      "GET /api/voice": async (route: Route) => {
        await route.abort();
      },
    });
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Studio readiness" })).toContainText(
      /Voice Profile\s*Unavailable\s*Could not reach \/api\/voice/,
    );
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
    await expect(page.getByRole("link", { name: "+ New daily post" })).toHaveAttribute("href", "/daily");
    await wf.getByRole("link", { name: /^Week/ }).click();
    await expect(page).toHaveURL(/\/week$/);
  });

  test("quick-start with a topic opens daily with it encoded", async ({ page }) => {
    await setup(page);
    await page.goto("/");
    await page.getByLabel("Quick-start a daily topic").fill("  AI & ops: 2026?  ");
    await page.getByRole("button", { name: "Draft angles →" }).click();
    await expect(page).toHaveURL(/\/daily\?topic=AI%20%26%20ops%3A%202026%3F$/);
  });

  test("quick-start with an empty topic opens daily", async ({ page }) => {
    await setup(page);
    await page.goto("/");
    await page.getByLabel("Quick-start a daily topic").fill("   ");
    await page.getByRole("button", { name: "Draft angles →" }).click();
    await expect(page).toHaveURL(/\/daily$/);
  });
});
