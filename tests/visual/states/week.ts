import { expect } from "@playwright/test";
import { type State } from "./types";

export const STATES: State[] = [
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
];
