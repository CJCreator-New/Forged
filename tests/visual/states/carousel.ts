import { expect } from "@playwright/test";
import { DATE, deckOk } from "../mocks";
import { type State } from "./types";

export const STATES: State[] = [
  { name: "carousel-empty", path: "/carousel" },
  {
    name: "carousel-deck",
    path: `/carousel?date=${DATE}&topic=Operations&angle=${encodeURIComponent("Five handoffs that quietly cost a week")}&format=carousel`,
    table: { "POST /api/deck": deckOk },
    act: async (page) => {
      await page.getByRole("checkbox", { name: "Carousel rendering on" }).check();
      await page.getByRole("button", { name: "Make the slides" }).click();
      await expect(page.getByText("Generated deck")).toBeVisible();
    },
  },
];
