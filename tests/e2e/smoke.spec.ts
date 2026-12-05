import { expect, test } from "@playwright/test";

test("home renders", async ({ page }) => {
  await page.route("**/api/**", (r) => r.fulfill({ json: {} }));
  await page.goto("/");
  await expect(page.locator("body")).toBeVisible();
});
