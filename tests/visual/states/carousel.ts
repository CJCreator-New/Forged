import { expect, type Page } from "@playwright/test";
import { DATE, deckOk } from "../mocks";
import { SAVE_OK, deckLong, exportJson, renderOk } from "./carousel.mocks";
import { fail, hold, type State } from "./types";

const ANGLE = "Five handoffs that quietly cost a week";
const PREFILLED = `/carousel?date=${DATE}&topic=Operations&angle=${encodeURIComponent(ANGLE)}&format=carousel`;
const LONG_TOPIC = "Operations handoffs across intake, approval, delivery, review and release in mid-sized service teams";
const LONG_ANGLE = "Five handoffs that quietly cost every ops team a full week, and the one metric that finally makes them visible";
const LONG = `/carousel?date=${DATE}&topic=${encodeURIComponent(LONG_TOPIC)}&angle=${encodeURIComponent(LONG_ANGLE)}&format=carousel`;

const stage = (page: Page, name: string) => page.getByRole("list", { name: "Carousel stages" }).getByRole("button", { name });
const section = (page: Page, name: string) => page.locator("summary").filter({ hasText: name });

async function dismissToasts(page: Page) {
  const toasts = page.getByRole("status", { name: "Notifications" }).getByRole("listitem");
  await expect(toasts.first()).toBeVisible();
  while ((await toasts.count()) > 0) {
    const before = await toasts.count();
    await toasts.first().getByRole("button", { name: "Dismiss" }).press("Enter");
    await expect(toasts).toHaveCount(before - 1);
  }
}

async function turnOnRendering(page: Page) {
  await page.getByRole("button", { name: "Turn on rendering" }).click();
  await dismissToasts(page);
}

async function makeSlides(page: Page) {
  await turnOnRendering(page);
  await page.getByRole("button", { name: "Make the slides" }).click();
}

export const STATES: State[] = [
  { name: "carousel-empty", path: "/carousel" },
  {
    name: "carousel-look-options",
    path: "/carousel",
    table: { "GET /api/logo": { present: true, kind: "png" }, "GET /api/icons": { names: ["chart-bar", "chart-line", "chart-pie", "chart-column-increasing", "chart-no-axes-combined"] } },
    act: async (page) => {
      await page.getByRole("radio", { name: "Dark tech" }).check();
      await page.getByRole("radiogroup", { name: "Corners" }).getByText("Very rounded", { exact: true }).click();
      await page.getByRole("radiogroup", { name: "Card style" }).getByText("Outlined", { exact: true }).click();
      await section(page, "Colour overrides").click();
      await page.getByLabel("Accent").fill("#ff7a59");
      await page.getByLabel("Background").fill("#12");
      await section(page, "Logo").click();
      await page.getByRole("switch", { name: "Add the logo to slides" }).click();
      await section(page, "Icons").click();
      await page.getByLabel("Search icons").fill("chart");
      await page.getByRole("button", { name: "Search", exact: true }).click();
      await expect(page.getByRole("button", { name: "chart-pie" })).toBeVisible();
    },
  },
  { name: "carousel-slides-empty", path: PREFILLED },
  {
    name: "carousel-loading",
    path: PREFILLED,
    settle: false,
    table: { "PATCH /api/features": SAVE_OK, "POST /api/deck": hold },
    act: async (page) => {
      await makeSlides(page);
      await expect(page.getByRole("status", { name: "Making the slides" })).toBeVisible();
    },
  },
  {
    name: "carousel-deck",
    path: PREFILLED,
    table: { "PATCH /api/features": SAVE_OK, "POST /api/deck": deckOk },
    act: async (page) => {
      await makeSlides(page);
      await expect(page.getByText("Generated deck")).toBeVisible();
      await page.getByRole("button", { name: /^Slide 4, stat/ }).click();
    },
  },
  {
    name: "carousel-error",
    path: PREFILLED,
    table: { "PATCH /api/features": SAVE_OK, "POST /api/deck": fail(500, "Could not make the slides. Check the Settings page and try again.") },
    act: async (page) => {
      await makeSlides(page);
      await expect(page.getByRole("button", { name: "Retry slides" })).toBeVisible();
    },
  },
  {
    name: "carousel-long",
    path: LONG,
    table: { "PATCH /api/features": SAVE_OK, "POST /api/deck": deckLong },
    act: async (page) => {
      await makeSlides(page);
      await expect(page.getByText("10 slides ready")).toBeVisible();
      await page.getByRole("button", { name: /^Slide 2, point/ }).click();
    },
  },
  {
    name: "carousel-render-off",
    path: "/carousel",
    act: async (page) => {
      await stage(page, "Render").click();
      await expect(page.getByRole("button", { name: "Render images" })).toBeVisible();
    },
  },
  {
    name: "carousel-rendering",
    path: PREFILLED,
    settle: false,
    table: { "PATCH /api/features": SAVE_OK, "POST /api/deck": deckOk, "POST /api/render": hold },
    act: async (page) => {
      await makeSlides(page);
      await page.getByRole("button", { name: "Continue to render" }).click();
      await page.getByRole("button", { name: "Render images" }).click();
      await expect(page.getByRole("status", { name: "Rendering the slide images" })).toBeVisible();
    },
  },
  {
    name: "carousel-rendered",
    path: PREFILLED,
    table: { "PATCH /api/features": SAVE_OK, "POST /api/deck": deckOk, "POST /api/render": renderOk, "POST /api/export/deck": exportJson },
    act: async (page) => {
      await makeSlides(page);
      await page.getByRole("button", { name: "Continue to render" }).click();
      await page.getByRole("button", { name: "Render images" }).click();
      await expect(page.getByRole("heading", { name: "Rendered files" })).toBeVisible();
      await page.getByLabel("Export format").selectOption("json");
      await page.getByRole("button", { name: "Export deck" }).click();
      await expect(page.getByRole("heading", { name: "Deck export summary" })).toBeVisible();
      await dismissToasts(page);
    },
  },
  {
    name: "carousel-render-error",
    path: PREFILLED,
    table: {
      "PATCH /api/features": SAVE_OK,
      "POST /api/render": fail(500, "Could not make the images. Check that the browser for rendering is installed, then try again."),
      "POST /api/export/deck": fail(500, "No saved deck for this date and channel. Make the slides first."),
    },
    act: async (page) => {
      await turnOnRendering(page);
      await stage(page, "Render").click();
      await page.getByRole("button", { name: "Export deck" }).click();
      await expect(page.getByRole("button", { name: "Retry export" })).toBeVisible();
      await page.getByRole("button", { name: "Render images" }).click();
      await expect(page.getByRole("button", { name: "Retry render" })).toBeVisible();
    },
  },
];
