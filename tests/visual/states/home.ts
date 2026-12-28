import { expect } from "@playwright/test";
import type { Route } from "@playwright/test";
import { baseTable, featureRows, voiceEmpty, voiceFilled } from "../mocks";
import { fail, type State } from "./types";

const readiness = (page: Parameters<NonNullable<State["act"]>>[0]) => page.getByRole("region", { name: "Studio readiness" });

async function holdVoiceBody(route: Route) {
  await route.request().frame().evaluate(() => {
    const read = Response.prototype.json;
    Response.prototype.json = function json(this: Response) {
      return new URL(this.url).pathname === "/api/voice" ? new Promise<never>(() => {}) : read.call(this);
    };
  });
  await route.fulfill({ json: voiceFilled });
}

const MANY_WEEKS = Array.from({ length: 128 }, (_, i) => `2026-W${String(53 - (i % 53)).padStart(2, "0")}`);
const LONG_TOPIC = "Why the handoff between sales and delivery is where most onboarding projects quietly lose their first two weeks";

export const STATES: State[] = [
  {
    name: "home-filled",
    path: "/",
    act: async (page) => {
      await expect(readiness(page).getByText("Loaded")).toBeVisible();
    },
  },
  {
    name: "home-empty",
    path: "/",
    table: { ...baseTable({ voice: voiceEmpty, weeks: [] }) },
    act: async (page) => {
      await expect(readiness(page).getByRole("link", { name: "Add writing samples" })).toBeVisible();
    },
  },
  {
    name: "home-loading",
    path: "/",
    table: { "GET /api/voice": holdVoiceBody },
    act: async (page) => {
      await expect(readiness(page)).toHaveAttribute("aria-busy", "true");
    },
  },
  {
    name: "home-unavailable",
    path: "/",
    table: {
      "GET /api/voice": fail(500, "Could not read the voice guide."),
      "GET /api/week": fail(500, "Could not list weeks."),
      "GET /api/features": fail(500, "Could not load settings."),
    },
    act: async (page) => {
      await expect(readiness(page).getByText("Unavailable")).toHaveCount(3);
    },
  },
  {
    name: "home-long",
    path: "/",
    table: { ...baseTable({ weeks: MANY_WEEKS, features: featureRows({ theme: "midnight-blueprint-high-contrast-editorial" }) }) },
    act: async (page) => {
      await expect(readiness(page).getByText("128")).toBeVisible();
      const topic = page.getByRole("textbox", { name: "Today's topic" });
      await topic.fill(LONG_TOPIC);
      await topic.press("Home");
      await expect.poll(() => topic.evaluate((el) => el.scrollLeft)).toBe(0);
    },
  },
];
