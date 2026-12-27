import { expect as baseExpect, test, type Page, type Route } from "@playwright/test";
import { holdHydration, mockApi } from "./helpers";
import { DEFAULTS, railTable } from "./mocks/settings";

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

async function setup(page: Page, opts: Parameters<typeof railTable>[0] = {}) {
  const calls = await mockApi(page, railTable(opts));
  return calls;
}

async function hydrated(page: Page) {
  await expect(page.getByRole("complementary")).not.toContainText("Checking…");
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

test.describe("theme", () => {
  test.use({ colorScheme: "dark" });

  test("defaults to the system scheme, switches and persists across reloads", async ({ page }) => {
    await setup(page);
    await page.goto("/");
    const html = page.locator("html");
    const group = page.getByRole("radiogroup", { name: "Theme" });
    await expect(html).toHaveAttribute("data-theme", "dark");
    await expect(group.getByRole("radio", { name: "Dark" })).toBeChecked();
    await group.getByText("Light", { exact: true }).click();
    await expect(html).toHaveAttribute("data-theme", "light");
    await expect(group.getByRole("radio", { name: "Light" })).toBeChecked();
    expect(await page.evaluate(() => localStorage.getItem("postline-theme"))).toBe("light");

    await page.reload();
    await expect(html).toHaveAttribute("data-theme", "light");
    await expect(group.getByRole("radio", { name: "Light" })).toBeChecked();

    await page.goto("/settings");
    await expect(html).toHaveAttribute("data-theme", "light");
  });

  test("the stored theme applies before the app hydrates", async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem("postline-theme", "light"));
    await setup(page);
    const release = await holdHydration(page);
    await page.goto("/", { waitUntil: "commit" });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    release();
  });

  test("light system preference starts light", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await setup(page);
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });

  test("arrow keys move the theme choice", async ({ page }) => {
    await setup(page);
    await page.goto("/");
    const group = page.getByRole("radiogroup", { name: "Theme" });
    await group.getByRole("radio", { name: "Dark" }).focus();
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });

  test("phone top bar has one theme button", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await setup(page);
    await page.goto("/");
    const btn = page.getByRole("button", { name: "Switch to light theme" });
    await expect(btn).toHaveCount(1);
    await expect(page.getByRole("radiogroup", { name: "Theme" })).toBeHidden();
    await btn.click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.getByRole("button", { name: "Switch to dark theme" })).toBeVisible();
  });
});

test.describe("jump menu", () => {
  const palette = (page: Page) => page.getByRole("dialog", { name: "Jump to" });
  const search = (page: Page) => page.getByRole("combobox", { name: "Search screens and actions" });

  test("Ctrl K opens it, typing filters and Enter goes there", async ({ page }) => {
    await setup(page);
    await page.goto("/");
    await hydrated(page);
    await page.keyboard.press("Control+k");
    await expect(palette(page)).toBeVisible();
    await expect(search(page)).toBeFocused();
    await search(page).fill("week");
    await expect(palette(page).getByRole("option").first()).toHaveText(/^Week/);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/week$/);
    await expect(palette(page)).toBeHidden();
  });

  test("the sidebar button opens it and Escape returns focus", async ({ page }) => {
    await setup(page);
    await page.goto("/");
    const trigger = page.getByRole("button", { name: /Jump to/ });
    await trigger.click();
    await expect(palette(page)).toBeVisible();
    await expect(palette(page).getByRole("option")).toHaveCount(8);
    await page.keyboard.press("Escape");
    await expect(palette(page)).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test("arrow keys move the active option", async ({ page }) => {
    await setup(page);
    await page.goto("/");
    await hydrated(page);
    await page.keyboard.press("Control+k");
    const options = palette(page).getByRole("option");
    await expect(options.nth(0)).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("ArrowDown");
    await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowUp");
    await expect(options.last()).toHaveAttribute("aria-selected", "true");
  });

  test("a topic that matches nothing offers to draft it", async ({ page }) => {
    await setup(page);
    await page.goto("/settings");
    await hydrated(page);
    await page.keyboard.press("Control+k");
    await search(page).fill("AI & ops");
    await expect(palette(page).getByRole("option")).toHaveCount(1);
    await expect(palette(page).getByRole("option")).toContainText("Draft a daily post about “AI & ops”");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/daily\?topic=AI%20%26%20ops$/);
  });

  test("it can switch the theme", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await setup(page);
    await page.goto("/");
    await hydrated(page);
    await page.keyboard.press("Control+k");
    await search(page).fill("theme");
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });

  test("phone top bar opens it too", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await setup(page);
    await page.goto("/");
    await page.getByRole("button", { name: "Jump to a screen or action" }).click();
    await expect(palette(page)).toBeVisible();
    const box = await palette(page).boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(360);
  });
});

test.describe("responsive", () => {
  for (const path of ["/", "/settings"]) {
    test(`phone: no sideways scroll on ${path} and the tab bar sits at the bottom`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 740 });
      await setup(page);
      await page.goto(path);
      await expect(navLink(page, "Settings")).toBeVisible();
      const { scroll, client } = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
      }));
      expect(scroll).toBeLessThanOrEqual(client);
      const boxes = await Promise.all(NAV.map((name) => navLink(page, name).boundingBox()));
      for (const box of boxes) {
        expect(box!.y).toBe(boxes[0]!.y);
        expect(box!.width).toBeGreaterThanOrEqual(44);
        expect(box!.height).toBeGreaterThanOrEqual(44);
      }
      expect(boxes[0]!.y + boxes[0]!.height).toBeGreaterThan(740 - 4);
      expect(boxes[5]!.x + boxes[5]!.width).toBeLessThanOrEqual(360);
    });
  }

  test("phone: the tab bar stays put while the page scrolls", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await setup(page);
    await page.goto("/settings");
    const before = await navLink(page, "Studio").boundingBox();
    await page.mouse.wheel(0, 600);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    const after = await navLink(page, "Studio").boundingBox();
    expect(after!.y).toBe(before!.y);
  });

  test("short viewport: bars scroll away so content keeps the screen", async ({ page }) => {
    await page.setViewportSize({ width: 640, height: 360 });
    await setup(page);
    await page.goto("/settings");
    const position = await mainNav(page).evaluate((el) => getComputedStyle(el).position);
    expect(position).toBe("static");
  });

  test("desktop: the sidebar is a column beside the content", async ({ page }) => {
    await setup(page);
    await page.goto("/");
    const first = await navLink(page, "Studio").boundingBox();
    const last = await navLink(page, "Settings").boundingBox();
    const main = await page.getByRole("main").boundingBox();
    expect(last!.y).toBeGreaterThan(first!.y);
    expect(main!.x).toBeGreaterThanOrEqual(first!.x + first!.width);
  });
});

test.describe("fallback screens", () => {
  test("unknown address shows a way back", async ({ page }) => {
    await setup(page);
    await page.goto("/no-such-screen");
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeAttached();
    await page.getByRole("main").getByRole("link", { name: "Go to Studio" }).click();
    await expect(page).toHaveURL(/\/$/);
  });
});
