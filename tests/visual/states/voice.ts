import { expect, type Page } from "@playwright/test";
import { voiceEmpty } from "../mocks";
import { fail, hold, type State } from "./types";
import { LONG_GUIDE, NEW_GUIDE, SAMPLE_TEXTS } from "./voice.mocks";

const sample = (page: Page, n: number) => page.getByRole("main").getByLabel(`Sample ${n}`, { exact: true });

async function guideShown(page: Page) {
  await expect(page.getByRole("main").getByRole("heading", { name: "Current guide" })).toBeVisible();
}

async function formShown(page: Page) {
  await expect(sample(page, 1)).toBeEnabled();
}

async function fillSamples(page: Page, count: number) {
  for (let n = 1; n <= count; n++) await sample(page, n).fill(SAMPLE_TEXTS[n - 1]);
}

export const STATES: State[] = [
  { name: "voice-filled", path: "/voice", act: guideShown },
  { name: "voice-empty", path: "/voice", table: { "GET /api/voice": voiceEmpty }, act: formShown },
  {
    name: "voice-loading",
    path: "/voice",
    settle: false,
    table: { "GET /api/voice": hold },
    act: async (page) => {
      await expect(page.getByRole("status", { name: "Loading voice guide" })).toBeVisible();
    },
  },
  {
    name: "voice-error",
    path: "/voice",
    table: { "GET /api/voice": fail(500, "Could not read voice profile.") },
    act: async (page) => {
      await expect(page.getByRole("main").getByRole("alert").filter({ hasText: "Could not read voice profile." })).toBeVisible();
    },
  },
  { name: "voice-long", path: "/voice", table: { "GET /api/voice": { exists: true, content: LONG_GUIDE } }, act: guideShown },
  {
    name: "voice-rebuild",
    path: "/voice",
    act: async (page) => {
      await page.getByRole("tab", { name: "Rebuild" }).click();
      await fillSamples(page, 3);
      await page.getByRole("button", { name: "Add sample" }).click();
      await expect(sample(page, 4)).toBeFocused();
    },
  },
  {
    name: "voice-rebuild-invalid",
    path: "/voice",
    act: async (page) => {
      await page.getByRole("tab", { name: "Rebuild" }).click();
      await page.getByRole("button", { name: "Add sample" }).click();
      await page.getByRole("button", { name: "Add sample" }).click();
      await fillSamples(page, 3);
      await sample(page, 4).fill(`${SAMPLE_TEXTS[3]} `.repeat(90));
      await expect(page.getByText("Sample 4 is too long.")).toBeVisible();
      await page.getByRole("heading", { name: "Rebuild from samples" }).click();
    },
  },
  {
    name: "voice-building",
    path: "/voice",
    settle: false,
    table: { "GET /api/voice": voiceEmpty, "POST /api/voice": hold },
    act: async (page) => {
      await fillSamples(page, 3);
      await page.getByRole("button", { name: "Build voice guide" }).click();
      await expect(page.getByRole("button", { name: "Building guide…" })).toBeVisible();
    },
  },
  {
    name: "voice-build-error",
    path: "/voice",
    table: { "GET /api/voice": voiceEmpty, "POST /api/voice": fail(502, "Generated voice profile was missing required sections.") },
    act: async (page) => {
      await fillSamples(page, 3);
      await page.getByRole("button", { name: "Build voice guide" }).click();
      await expect(page.getByRole("main").getByRole("alert").filter({ hasText: "missing required sections" })).toBeVisible();
    },
  },
  {
    name: "voice-saved",
    path: "/voice",
    table: { "GET /api/voice": voiceEmpty, "POST /api/voice": { ok: true, path: "voice.md", content: NEW_GUIDE } },
    act: async (page) => {
      await fillSamples(page, 3);
      await page.getByRole("button", { name: "Build voice guide" }).click();
      await expect(page.getByRole("heading", { name: "Current guide" })).toBeFocused();
    },
  },
];
