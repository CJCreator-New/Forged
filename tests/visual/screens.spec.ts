import { expect, test } from "@playwright/test";
import { mockApi } from "../e2e/helpers";
import { FIXED_NOW, baseTable } from "./mocks";
import { STATES } from "./states";

const THEMES = ["light", "dark"] as const;
const WIDTHS = [360, 768, 1280] as const;

for (const state of STATES) {
  for (const theme of THEMES) {
    for (const width of WIDTHS) {
      test(`${state.name} ${theme} ${width}`, async ({ page }) => {
        await page.clock.setFixedTime(FIXED_NOW);
        await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
        await page.addInitScript((t) => window.localStorage.setItem("postline-theme", t), theme);
        await page.setViewportSize({ width, height: 900 });
        await mockApi(page, { ...baseTable(), ...(state.table ?? {}) });
        const settle = state.settle !== false;
        await page.goto(state.path);
        if (settle) await page.waitForLoadState("networkidle");
        if (state.act) await state.act(page);
        if (settle) await page.waitForLoadState("networkidle");
        await page.evaluate(async () => {
          await document.fonts.ready;
          document.querySelectorAll("nextjs-portal").forEach((el) => el.remove());
          window.scrollTo(0, 0);
        });
        await expect(page).toHaveScreenshot(`${state.name}-${theme}-${width}.png`, { fullPage: true });
      });
    }
  }
}
