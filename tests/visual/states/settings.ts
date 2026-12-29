import { expect, type Page } from "@playwright/test";
import { featureRows } from "../mocks";
import { settingsEmpty, settingsLong } from "./settings.mocks";
import { fail, hold, type State } from "./types";

const main = (page: Page) => page.getByRole("main");
const toggle = (page: Page, name: string) => main(page).getByRole("switch", { name, exact: true });
const pick = (page: Page, group: string, option: string) => main(page).getByRole("radiogroup", { name: group, exact: true }).getByText(option, { exact: true }).click();
const openDetails = (page: Page, title: string) => main(page).locator("summary").filter({ hasText: title }).click();
const save = (page: Page) => main(page).getByRole("button", { name: "Save settings" }).click();

async function loaded(page: Page) {
  await expect(main(page).getByRole("status").filter({ hasText: "Loading key status" })).toHaveCount(0);
  await expect(main(page).getByRole("region", { name: "API keys", exact: true })).not.toHaveAttribute("aria-busy", "true");
}

const after = (act: (page: Page) => Promise<void>) => async (page: Page) => {
  await loaded(page);
  await act(page);
};

async function changeThree(page: Page) {
  await toggle(page, "Trend mode").click();
  await pick(page, "Default length tier (length)", "Long");
  await pick(page, "Theme (theme)", "Warm paper");
  await expect(main(page).getByText("3 unsaved changes")).toBeVisible();
}

export const STATES: State[] = [
  { name: "settings-filled", path: "/settings", act: loaded },
  {
    name: "settings-empty",
    path: "/settings",
    table: { "GET /api/settings": settingsEmpty },
    act: after(async (page) => {
      await expect(main(page).getByText("No model routes found")).toBeVisible();
    }),
  },
  {
    name: "settings-loading",
    path: "/settings",
    settle: false,
    table: { "GET /api/settings": hold },
    act: async (page) => {
      await expect(main(page).getByRole("region", { name: "API keys", exact: true })).toHaveAttribute("aria-busy", "true");
      await expect(page.getByRole("navigation", { name: "Main navigation" }).getByText("2026-W49")).toBeAttached();
      await expect(main(page).getByRole("button", { name: "Save settings" })).toBeEnabled();
    },
  },
  {
    name: "settings-error",
    path: "/settings",
    table: { "GET /api/settings": fail(500, "Could not load workspace settings.") },
    act: after(async (page) => {
      await expect(main(page).getByRole("alert").filter({ hasText: "Could not load workspace settings." })).toBeVisible();
    }),
  },
  {
    name: "settings-long",
    path: "/settings",
    table: { "GET /api/settings": settingsLong },
    act: after(async (page) => {
      await expect(main(page).getByText("15,576")).toBeVisible();
    }),
  },
  {
    name: "settings-unsaved",
    path: "/settings",
    act: after(async (page) => {
      await openDetails(page, "Carousel styling");
      await openDetails(page, "Logo overlay");
      await changeThree(page);
      await pick(page, "Card", "Shadow");
      await toggle(page, "Logo enabled").click();
      await expect(main(page).getByText("5 unsaved changes")).toBeVisible();
    }),
  },
  {
    name: "settings-invalid",
    path: "/settings",
    act: after(async (page) => {
      await page.getByLabel("Minimum logged posts (min_posts)").fill("");
      await page.getByLabel("Minimum posts per topic/format group (min_group)").fill("");
      await save(page);
      await expect(main(page).getByText("Minimum logged posts must be a whole number of at least 1.")).toBeVisible();
    }),
  },
  {
    name: "settings-saving",
    path: "/settings",
    settle: false,
    table: { "PATCH /api/features": hold },
    act: after(async (page) => {
      await changeThree(page);
      await save(page);
      await expect(main(page).getByRole("button", { name: "Saving…" })).toBeVisible();
    }),
  },
  {
    name: "settings-saved",
    path: "/settings",
    table: { "PATCH /api/features": { ok: true }, "GET /api/features": featureRows({ icons: true }) },
    act: after(async (page) => {
      await toggle(page, "Icons").click();
      await save(page);
      await expect(main(page).getByText("Saved settings to config/features.local.json.")).toBeVisible();
    }),
  },
  {
    name: "settings-save-error",
    path: "/settings",
    table: { "PATCH /api/features": fail(400, "Variants must be 1, 2 or 3.") },
    act: after(async (page) => {
      await changeThree(page);
      await save(page);
      await expect(main(page).getByRole("alert").filter({ hasText: "Variants must be" })).toBeVisible();
    }),
  },
];
