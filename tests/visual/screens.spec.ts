// Visual baseline for the UI refactor: every screen x key state x theme x width.
// Baselines come from the dev container's Chromium, so this is a local refactor gate, not a CI check.
import { expect, test, type Page } from "@playwright/test";
import { mockApi, type ApiTable } from "../e2e/helpers";
import {
  DATE,
  FIXED_NOW,
  baseTable,
  deckOk,
  draftsOk,
  featureRows,
  ideasOk,
  voiceEmpty,
} from "./mocks";

const THEMES = ["light", "dark"] as const;
const WIDTHS = [360, 768, 1280] as const;
const fail = (status: number, error: string) => async (route: import("@playwright/test").Route) => {
  await route.fulfill({ status, json: { error } });
};

// Hidden in every shot: the Next.js dev-tools badge (dev-only, position and state vary). Removed before each
// shot below; this rule is a fallback if Next re-inserts it.
type State = { name: string; path: string; table?: ApiTable; act?: (page: Page) => Promise<void> };

const STATES: State[] = [
  { name: "home-filled", path: "/" },
  { name: "home-empty", path: "/", table: { ...baseTable({ voice: voiceEmpty, weeks: [] }) } },
  { name: "daily-empty", path: "/daily" },
  {
    name: "daily-angles",
    path: "/daily",
    table: { "POST /api/ideas": ideasOk },
    act: async (page) => {
      await page.locator("#topic").fill("Ops automation");
      await page.getByRole("button", { name: "Get angles" }).click();
      await expect(page.getByText(ideasOk.angles[0].title).first()).toBeVisible();
    },
  },
  {
    name: "daily-drafts",
    path: "/daily",
    table: { "POST /api/ideas": ideasOk, "POST /api/pick": draftsOk },
    act: async (page) => {
      await page.locator("#topic").fill("Ops automation");
      await page.getByRole("button", { name: "Get angles" }).click();
      await page.getByRole("button", { name: "Draft this angle" }).first().click();
      await expect(page.getByText("Step 3. Your drafts")).toBeVisible();
    },
  },
  {
    name: "daily-error",
    path: "/daily",
    table: { "POST /api/ideas": fail(500, "Could not get angles. Check Settings and try again.") },
    act: async (page) => {
      await page.locator("#topic").fill("Ops automation");
      await page.getByRole("button", { name: "Get angles" }).click();
      await expect(page.getByText("Could not get angles. Check Settings and try again.")).toBeVisible();
    },
  },
  { name: "carousel-empty", path: "/carousel" },
  {
    name: "carousel-deck",
    path: `/carousel?date=${DATE}&topic=Operations&angle=${encodeURIComponent("Five handoffs that quietly cost a week")}&format=carousel`,
    table: { "GET /api/features": featureRows({ carousel_render: true }), "POST /api/deck": deckOk },
    act: async (page) => {
      await page.getByRole("button", { name: "Make the slides" }).click();
      await expect(page.getByText("Generated deck")).toBeVisible();
    },
  },
  {
    name: "week-schedule",
    path: "/week",
    act: async (page) => {
      await page.getByRole("tab", { name: /Schedule/ }).click();
      await expect(page.getByRole("tab", { name: /Schedule/ })).toHaveAttribute("aria-selected", "true");
    },
  },
  {
    name: "week-perf",
    path: "/week",
    act: async (page) => {
      await page.getByRole("tab", { name: "Performance" }).click();
      await expect(page.getByText("Your last 4 AI carousels averaged 1,200 reach.").first()).toBeVisible();
    },
  },
  { name: "settings-filled", path: "/settings" },
  {
    name: "settings-error",
    path: "/settings",
    table: { "GET /api/features": fail(500, "Could not read config/features.json.") },
  },
  { name: "voice-filled", path: "/voice" },
];

for (const state of STATES) {
  for (const theme of THEMES) {
    for (const width of WIDTHS) {
      test(`${state.name} ${theme} ${width}`, async ({ page }) => {
        await page.clock.setFixedTime(FIXED_NOW);
        await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
        await page.addInitScript((t) => window.localStorage.setItem("postline-theme", t), theme);
        await page.setViewportSize({ width, height: 900 });
        await mockApi(page, { ...baseTable(), ...(state.table ?? {}) });
        await page.goto(state.path);
        await page.waitForLoadState("networkidle");
        if (state.act) await state.act(page);
        await page.waitForLoadState("networkidle");
        await page.evaluate(async () => {
          await document.fonts.ready;
          // The dev-tools portal carries an inline style that beats injected CSS, so remove it.
          document.querySelectorAll("nextjs-portal").forEach((el) => el.remove());
        });
        await expect(page).toHaveScreenshot(`${state.name}-${theme}-${width}.png`, { fullPage: true });
      });
    }
  }
}
