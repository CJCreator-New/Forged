import { expect, type Page } from "@playwright/test";
import { draftsOk, ideasOk } from "../mocks";
import { LONG_TOPIC, draftsHumanised, draftsLong, draftsMixed, ideasLong } from "./daily.mocks";
import { fail, hold, type State } from "./types";

const main = (page: Page) => page.getByRole("main");

async function askAngles(page: Page, topic = "Ops automation") {
  await page.locator("#topic").fill(topic);
  await main(page).getByRole("button", { name: "Get angles" }).click();
}

async function toAngles(page: Page, topic?: string) {
  await askAngles(page, topic);
  await expect(main(page).getByRole("radiogroup", { name: "Pick an angle" })).toBeVisible();
}

async function askDrafts(page: Page, topic?: string) {
  await toAngles(page, topic);
  await main(page).getByRole("button", { name: "Draft this angle" }).click();
}

async function toDrafts(page: Page, topic?: string) {
  await askDrafts(page, topic);
  await expect(main(page).getByRole("tab", { name: /LinkedIn/ })).toBeVisible();
}

async function settle(page: Page) {
  await page.mouse.move(0, 0);
  await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
}

export const STATES: State[] = [
  { name: "daily-empty", path: "/daily" },
  {
    name: "daily-angles-loading",
    path: "/daily",
    settle: false,
    table: { "POST /api/ideas": hold },
    act: async (page) => {
      await askAngles(page);
      await expect(main(page).getByText("Getting angles for")).toBeVisible();
      await settle(page);
    },
  },
  {
    name: "daily-angles",
    path: "/daily",
    table: { "POST /api/ideas": ideasOk },
    act: async (page) => {
      await toAngles(page);
      await settle(page);
    },
  },
  {
    name: "daily-angles-empty",
    path: "/daily",
    table: { "POST /api/ideas": { ...ideasOk, angles: [] } },
    act: async (page) => {
      await askAngles(page);
      await expect(main(page).getByText("No angles came back")).toBeVisible();
      await settle(page);
    },
  },
  {
    name: "daily-error",
    path: "/daily",
    table: { "POST /api/ideas": fail(500, "Could not get angles. Check Settings and try again.") },
    act: async (page) => {
      await askAngles(page);
      await expect(main(page).getByText("Could not get angles. Check Settings and try again.")).toBeVisible();
      await settle(page);
    },
  },
  {
    name: "daily-angles-long",
    path: "/daily",
    table: { "POST /api/ideas": ideasLong },
    act: async (page) => {
      await toAngles(page, LONG_TOPIC);
      await settle(page);
    },
  },
  {
    name: "daily-drafts-loading",
    path: "/daily",
    settle: false,
    table: { "POST /api/ideas": ideasOk, "POST /api/pick": hold },
    act: async (page) => {
      await askDrafts(page);
      await expect(main(page).getByText("Drafting one post per channel.")).toBeVisible();
      await settle(page);
    },
  },
  {
    name: "daily-drafts",
    path: "/daily",
    table: { "POST /api/ideas": ideasOk, "POST /api/pick": draftsOk },
    act: async (page) => {
      await toDrafts(page);
      await settle(page);
    },
  },
  {
    name: "daily-drafts-issues",
    path: "/daily",
    table: { "POST /api/ideas": ideasOk, "POST /api/pick": draftsMixed },
    act: async (page) => {
      await toDrafts(page);
      await main(page).getByRole("tab", { name: /Instagram/ }).click();
      await expect(main(page).getByText("Contains an emoji.")).toBeVisible();
      await settle(page);
    },
  },
  {
    name: "daily-drafts-failed",
    path: "/daily",
    table: { "POST /api/ideas": ideasOk, "POST /api/pick": draftsMixed },
    act: async (page) => {
      await toDrafts(page);
      await main(page).getByRole("tab", { name: /Facebook/ }).click();
      await expect(main(page).getByText("The Facebook draft could not be made.")).toBeVisible();
      await settle(page);
    },
  },
  {
    name: "daily-drafts-error",
    path: "/daily",
    table: { "POST /api/ideas": ideasOk, "POST /api/pick": fail(500, "Could not draft the posts. Check your model keys in Settings and try again.") },
    act: async (page) => {
      await askDrafts(page);
      await expect(main(page).getByText("Could not draft the posts.")).toBeVisible();
      await settle(page);
    },
  },
  {
    name: "daily-drafts-save-error",
    path: "/daily",
    table: {
      "POST /api/ideas": ideasOk,
      "POST /api/pick": draftsMixed,
      "PATCH /api/pick": fail(500, "Could not save the LinkedIn draft. Check that the content folder can be written, then try again."),
    },
    act: async (page) => {
      await toDrafts(page);
      await main(page).getByRole("button", { name: "Edit LinkedIn draft" }).click();
      await main(page).getByRole("textbox", { name: "LinkedIn draft body" }).fill("Most automation projects speed up the step that was never slow.\n\nTime the waiting first.");
      await main(page).getByRole("button", { name: "Done editing LinkedIn draft" }).click();
      await expect(main(page).getByText("Could not save the LinkedIn draft.")).toBeVisible();
      await settle(page);
    },
  },
  {
    name: "daily-drafts-diff",
    path: "/daily",
    table: { "POST /api/ideas": ideasOk, "POST /api/pick": draftsHumanised },
    act: async (page) => {
      await toDrafts(page);
      await main(page).getByRole("button", { name: /^Compare LinkedIn draft/ }).click();
      await expect(page.getByRole("dialog", { name: "Humanise changes" })).toBeVisible();
    },
  },
  {
    name: "daily-drafts-long",
    path: "/daily",
    table: { "POST /api/ideas": ideasOk, "POST /api/pick": draftsLong },
    act: async (page) => {
      await toDrafts(page);
      await settle(page);
    },
  },
];
