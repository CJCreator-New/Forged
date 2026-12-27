import { expect } from "@playwright/test";
import { draftsOk, ideasOk } from "../mocks";
import { fail, type State } from "./types";

export const STATES: State[] = [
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
];
