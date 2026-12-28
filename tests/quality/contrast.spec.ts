import { expect, test } from "@playwright/test";
import { mockApi } from "../e2e/helpers";
import { baseTable } from "../visual/mocks";

const TEXT = 4.5;
const NON_TEXT = 3;

const PAIRS: [fg: string, bg: string, min: number][] = [
  ...["background", "surface", "sunken", "raised", "surface-rail", "accent-soft"].flatMap((bg): [string, string, number][] => [
    ["foreground", bg, TEXT],
    ["muted", bg, TEXT],
    ["subtle", bg, TEXT],
    ["accent-text", bg, TEXT],
    ["focus-ring", bg, NON_TEXT],
    ["border-strong", bg, NON_TEXT],
  ]),
  ["on-accent", "accent", TEXT],
  ["on-accent", "accent-hover", TEXT],
  ["success-text", "success-bg", TEXT],
  ["success-text", "surface", TEXT],
  ["success-text", "surface-rail", TEXT],
  ["warning-text", "warning-bg", TEXT],
  ["warning-text", "surface", TEXT],
  ["warning-text", "surface-rail", TEXT],
  ["danger-text", "danger-bg", TEXT],
  ["danger-text", "surface", TEXT],
  ["accent", "surface", NON_TEXT],
  ["accent", "background", NON_TEXT],
  ["accent", "accent-soft", NON_TEXT],
];

for (const theme of ["light", "dark"] as const) {
  test(`token contrast ${theme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.addInitScript((t) => window.localStorage.setItem("postline-theme", t), theme);
    await mockApi(page, baseTable());
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    const rows = await page.evaluate((pairs) => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1;
      const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
      const probe = document.createElement("div");
      document.body.appendChild(probe);
      const rgb = (name: string) => {
        probe.style.color = `var(--color-${name})`;
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = getComputedStyle(probe).color;
        ctx.fillRect(0, 0, 1, 1);
        const d = ctx.getImageData(0, 0, 1, 1).data;
        return [d[0], d[1], d[2]];
      };
      const channel = (x: number) => {
        const v = x / 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      };
      const lum = ([r, g, b]: number[]) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
      const out = pairs.map(([fg, bg, min]) => {
        const a = lum(rgb(fg));
        const z = lum(rgb(bg));
        return { pair: `${fg} on ${bg}`, min, ratio: Math.round(((Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05)) * 100) / 100 };
      });
      probe.remove();
      return out;
    }, PAIRS);
    const failures = rows.filter((r) => r.ratio < r.min);
    const minText = Math.min(...rows.filter((r) => r.min === 4.5).map((r) => r.ratio));
    const minNonText = Math.min(...rows.filter((r) => r.min === 3).map((r) => r.ratio));
    const summary = `contrast ${theme}: ${rows.length} pairs, lowest text ${minText}:1, lowest non-text ${minNonText}:1, failures ${failures.length}`;
    console.log(summary);
    test.info().annotations.push({ type: "contrast", description: summary });
    expect(failures, JSON.stringify(failures)).toEqual([]);
  });
}
