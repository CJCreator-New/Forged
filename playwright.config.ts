import fs from "node:fs";
import { defineConfig, devices } from "@playwright/test";

// UI safety net for the refactor. Every /api call is mocked per test, so no model, search or file write happens.
const PORT = Number(process.env.E2E_PORT ?? 3100);
// Cloud dev containers ship a preinstalled Chromium; CI runs `npx playwright install chromium` instead.
const PREINSTALLED = "/opt/pw-browsers/chromium";
const executablePath = process.env.PW_CHROMIUM ?? (fs.existsSync(PREINSTALLED) ? PREINSTALLED : undefined);

export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  retries: 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "off",
    launchOptions: executablePath ? { executablePath, args: ["--headless=new"] } : {},
  },
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.001, animations: "disabled" } },
  projects: [
    { name: "e2e", testDir: "tests/e2e", use: { ...devices["Desktop Chrome"], deviceScaleFactor: 1 } },
    { name: "visual", testDir: "tests/visual", use: { ...devices["Desktop Chrome"], deviceScaleFactor: 1 } },
  ],
  webServer: {
    command: `npx next dev -H 127.0.0.1 -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
