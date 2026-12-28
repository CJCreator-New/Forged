import fs from "node:fs";
import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);
const PREINSTALLED = "/opt/pw-browsers/chromium";
const executablePath = process.env.PW_CHROMIUM ?? (fs.existsSync(PREINSTALLED) ? PREINSTALLED : undefined);

const [current, total] = (process.env.E2E_SHARD ?? "1/1").split("/").map(Number);

export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  retries: 0,
  shard: { current, total },
  workers: process.env.CI ? "100%" : undefined,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "off",
    launchOptions: executablePath ? { executablePath, args: ["--headless=new"] } : {},
  },
  expect: { toHaveScreenshot: { threshold: 0.05, maxDiffPixelRatio: 0.001, animations: "disabled" } },
  projects: [
    { name: "e2e", testDir: "tests/e2e", use: { ...devices["Desktop Chrome"], deviceScaleFactor: 1 } },
    { name: "visual", testDir: "tests/visual", use: { ...devices["Desktop Chrome"], deviceScaleFactor: 1 } },
    { name: "quality", testDir: "tests/quality", teardown: "quality-summary", use: { ...devices["Desktop Chrome"], deviceScaleFactor: 1 } },
    { name: "quality-summary", testDir: "tests/quality", testMatch: /summary\.ts$/ },
  ],
  webServer: {
    command: `npx next dev -H 127.0.0.1 -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
