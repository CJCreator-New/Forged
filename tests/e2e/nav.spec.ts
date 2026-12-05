import { expect as baseExpect, test, type Page, type Route } from "@playwright/test";
import { mockApi } from "./helpers";
import { DEFAULTS, railTable } from "./mocks/settings";

// Shared next dev server: first visits compile pages, so allow for load from other suites.
const expect = baseExpect.configure({ timeout: 15_000 });

const NAV = ["Studio", "Daily", "Week", "Carousel", "Voice", "Settings"] as const;
const HREF: Record<(typeof NAV)[number], string> = {
  Studio: "/",
  Daily: "/daily",
  Week: "/week",
  Carousel: "/carousel",
  Voice: "/voice",
  Settings: "/settings",
};

const mainNav = (page: Page) => page.getByRole("navigation", { name: "Main navigation" });
const navLink = (page: Page, name: string) => mainNav(page).getByRole("link", { name: new RegExp(`^${name}`) });

/** Rail + home mocks. Other pages' own calls get any JSON; only nav behaviour is asserted. */
async function setup(page: Page, opts: Parameters<typeof railTable>[0] = {}) {
  const calls = await mockApi(page, railTable(opts));
  return calls;
}

test.describe("nav rail", () => {
  test("lists every section with the right href", async ({ page }) => {
    await setup(page);
    await page.goto("/");
    for (const name of NAV) await expect(navLink(page, name)).toHaveAttribute("href", HREF[name]);
    await expect(mainNav(page).getByRole("link")).toHaveCount(NAV.length);
  });

  for (const name of NAV) {
    test(`marks ${name} active on ${HREF[name]}`, async ({ page }) => {
      await setup(page);
      await page.goto(HREF[name]);
      await expect(navLink(page, name)).toHaveAttribute("aria-current", "page");
      for (const other of NAV.filter((n) => n !== name)) {
        await expect(navLink(page, other)).not.toHaveAttribute("aria-current", "page");
      }
    });
  }

  test("clicking a link navigates and moves the active marker", async ({ page }) => {
    await setup(page);
    await page.goto("/");
    await navLink(page, "Settings").click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(navLink(page, "Settings")).toHaveAttribute("aria-current", "page");
    await expect(navLink(page, "Studio")).not.toHaveAttribute("aria-current", "page");
  });

  test("brand link goes home", async ({ page }) => {
    await setup(page);
    await page.goto("/settings");
    await page.getByRole("link", { name: /Postline/ }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("voice ready, latest week badge, humanise on", async ({ page }) => {
    await setup(page, { voice: true, weeks: ["2026-W49", "2026-W48"] });
    await page.goto("/");
    await expect(navLink(page, "Voice")).toContainText("(voice.md loaded)");
    await expect(navLink(page, "Week")).toContainText("2026-W49");
    const rail = page.getByRole("complementary");
    await expect(rail).toContainText(/Voice guide\s*Loaded/);
    await expect(rail).toContainText(/Humanise\s*On/);
    await expect(rail).toContainText(/Storage\s*content\//);
  });

  test("voice missing, no weeks, humanise off", async ({ page }) => {
    await setup(page, { voice: false, weeks: [], features: { ...DEFAULTS, humanise: false } });
    await page.goto("/");
    await expect(navLink(page, "Voice")).toContainText("(voice.md not set)");
    await expect(navLink(page, "Week")).toHaveText("Week");
    const rail = page.getByRole("complementary");
    await expect(rail).toContainText(/Voice guide\s*Not set/);
    await expect(rail).toContainText(/Humanise\s*Off/);
  });

  test("rail status degrades when the APIs fail", async ({ page }) => {
    await mockApi(page, {
      "GET /api/voice": async (route: Route) => {
        await route.fulfill({ status: 500, json: {} });
      },
      "GET /api/week": async (route: Route) => {
        await route.abort();
      },
      "GET /api/features": async (route: Route) => {
        await route.fulfill({ status: 500, json: {} });
      },
    });
    await page.goto("/");
    const rail = page.getByRole("complementary");
    await expect(rail).toContainText(/Voice guide\s*Unavailable/);
    await expect(rail).toContainText(/Humanise\s*—/);
    await expect(navLink(page, "Voice")).toHaveText("Voice");
  });

  test("rail shows Checking… until status loads", async ({ page }) => {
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
    const rail = page.getByRole("complementary");
    await expect(rail).toContainText(/Voice guide\s*Checking…/);
    await expect(rail).toContainText(/Humanise\s*Checking…/);
    release();
    await expect(rail).toContainText(/Voice guide\s*Loaded/);
  });
});

test.describe("skip link", () => {
  test("is the first tab stop and moves focus to main content", async ({ page }) => {
    await setup(page);
    await page.goto("/settings");
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to main content" });
    await expect(skip).toBeFocused();
    await expect(skip).toHaveAttribute("href", "#main-content");
    await page.keyboard.press("Enter");
    await expect(page.locator("#main-content")).toBeFocused();
    await expect(page.getByRole("main")).toHaveAttribute("id", "main-content");
  });
});

test.describe("theme toggle", () => {
  test.use({ colorScheme: "dark" });

  test("defaults to the system scheme, toggles and persists across reloads", async ({ page }) => {
    await setup(page);
    await page.goto("/");
    const html = page.locator("html");
    await expect(html).toHaveAttribute("data-theme", "dark");
    const toLight = page.getByRole("button", { name: "Switch to light theme" }).filter({ visible: true });
    await expect(toLight).toHaveText("Dark · Switch");
    await expect(toLight).toHaveAttribute("aria-pressed", "false");
    await toLight.click();
    await expect(html).toHaveAttribute("data-theme", "light");
    const toDark = page.getByRole("button", { name: "Switch to dark theme" }).filter({ visible: true });
    await expect(toDark).toHaveText("Light · Switch");
    await expect(toDark).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => localStorage.getItem("postline-theme"))).toBe("light");

    await page.reload();
    await expect(html).toHaveAttribute("data-theme", "light");
    await expect(page.getByRole("button", { name: "Switch to dark theme" }).filter({ visible: true })).toBeVisible();

    await page.goto("/settings");
    await expect(html).toHaveAttribute("data-theme", "light");
  });

  test("light system preference starts light", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await setup(page);
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });

  test("mobile header toggle works too", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await setup(page);
    await page.goto("/");
    const btn = page.getByRole("button", { name: "Switch to light theme" }).filter({ visible: true });
    await expect(btn).toHaveCount(1);
    await expect(btn).toHaveText("Light");
    await btn.click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.getByRole("button", { name: "Switch to dark theme" }).filter({ visible: true })).toHaveText("Dark");
  });
});

test.describe("responsive", () => {
  for (const path of ["/", "/settings"]) {
    test(`no horizontal overflow at 360px on ${path} and nav links wrap`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 740 });
      await setup(page);
      await page.goto(path);
      await expect(navLink(page, "Settings")).toBeVisible();
      const { scroll, client } = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
      }));
      expect(scroll).toBeLessThanOrEqual(client);
      // Wrapped onto more than one row: first and last links sit at different heights.
      const first = await navLink(page, "Studio").boundingBox();
      const last = await navLink(page, "Settings").boundingBox();
      expect(last!.y).toBeGreaterThan(first!.y);
      expect(last!.x + last!.width).toBeLessThanOrEqual(360);
    });
  }
});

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
