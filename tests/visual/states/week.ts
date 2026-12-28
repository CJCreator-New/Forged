import { expect, type Page, type Route } from "@playwright/test";
import { fail, hold, type State } from "./types";
import { briefOnlyWeek, emptyWeek, filledWeek, longWeek, perfBelow, perfLong, perfRanked, pillarOnlyWeek, weekGet } from "./week.mocks";

const filled = { "GET /api/week": weekGet(filledWeek), "GET /api/perf": perfRanked };
const empty = { "GET /api/week": weekGet(emptyWeek, []), "GET /api/perf": perfBelow };
const long = { "GET /api/week": weekGet(longWeek), "GET /api/perf": perfLong };

async function openTab(page: Page, name: RegExp) {
  await expect(page.getByLabel("Campaign goal")).toBeEnabled();
  await page.getByRole("tab", { name }).click();
  await expect(page.getByRole("tab", { name })).toHaveAttribute("aria-selected", "true");
}

async function openSchedule(page: Page) {
  await openTab(page, /Schedule/);
  await expect(page.getByRole("tab", { name: /^Monday/ })).toBeVisible();
}

async function openPerf(page: Page) {
  await openTab(page, /Performance/);
  await expect(page.getByRole("progressbar", { name: "Performance loop progress" })).toBeVisible();
}

export const STATES: State[] = [
  {
    name: "week-brief-empty",
    path: "/week",
    table: empty,
    act: async (page) => {
      await expect(page.getByLabel("Campaign goal")).toBeEnabled();
    },
  },
  {
    name: "week-brief-filled",
    path: "/week",
    table: filled,
    act: async (page) => {
      await expect(page.getByLabel("Campaign goal")).toHaveValue(/handoffs/);
      await page.getByText("Output options").click();
      await expect(page.getByLabel("Format")).toBeVisible();
    },
  },
  {
    name: "week-brief-invalid",
    path: "/week",
    table: empty,
    act: async (page) => {
      await expect(page.getByLabel("Campaign goal")).toBeEnabled();
      await page.getByLabel("Campaign goal").focus();
      await page.getByLabel("Audience").focus();
      await page.getByLabel("Week, like 2026-W48").fill("2026-W99");
      await page.getByLabel("Week, like 2026-W48").press("Enter");
      await expect(page.getByText("Week not recognised. Use the form 2026-W48.")).toBeVisible();
    },
  },
  {
    name: "week-brief-generating",
    path: "/week",
    settle: false,
    table: { ...empty, "POST /api/week": hold },
    act: async (page) => {
      await expect(page.getByLabel("Campaign goal")).toBeEnabled();
      await page.getByLabel("Campaign goal").fill("Show that handoffs, not tasks, slow ops teams down");
      await page.getByRole("button", { name: "Generate pillar and 21 posts" }).click();
      await expect(page.getByText("Writing the pillar draft and 21 posts. This can take a few minutes.")).toBeVisible();
    },
  },
  {
    name: "week-brief-generate-error",
    path: "/week",
    table: { ...empty, "POST /api/week": fail(502, "Could not generate the week. No model answered. Check your keys in Settings, then try again.") },
    act: async (page) => {
      await expect(page.getByLabel("Campaign goal")).toBeEnabled();
      await page.getByLabel("Campaign goal").fill("Show that handoffs, not tasks, slow ops teams down");
      await page.getByRole("button", { name: "Generate pillar and 21 posts" }).click();
      await expect(page.getByText(/No model answered/)).toBeVisible();
    },
  },
  {
    name: "week-brief-long",
    path: "/week",
    table: long,
    act: async (page) => {
      await expect(page.getByLabel("Campaign goal")).toHaveValue(/handoffs/);
    },
  },
  {
    name: "week-loading",
    path: "/week",
    settle: false,
    held: ["GET /api/week"],
    table: {
      "GET /api/week": (route: Route) => (new URL(route.request().url()).searchParams.get("week") ? hold() : { weeks: ["2026-W49", "2026-W48"] }),
    },
    act: async (page) => {
      await expect(page.getByRole("tabpanel", { name: /Brief/ })).toHaveAttribute("aria-busy", "true");
      await expect(page.getByLabel("Campaign goal")).toBeDisabled();
    },
  },
  {
    name: "week-load-error",
    path: "/week",
    table: {
      "GET /api/week": (route: Route) =>
        new URL(route.request().url()).searchParams.get("week")
          ? route.fulfill({ status: 500, json: { error: "Could not read weeks/2026-W49. Check that the content folder exists, then try again." } })
          : { weeks: ["2026-W49"] },
    },
    act: async (page) => {
      await expect(page.getByText(/Could not read weeks/)).toBeVisible();
    },
  },
  {
    name: "week-pillar",
    path: "/week",
    table: filled,
    act: async (page) => {
      await openTab(page, /Pillar/);
      await expect(page.getByRole("button", { name: "Edit pillar" })).toBeVisible();
    },
  },
  {
    name: "week-pillar-empty",
    path: "/week",
    table: { ...empty, "GET /api/week": weekGet(briefOnlyWeek) },
    act: async (page) => {
      await openTab(page, /Pillar/);
      await expect(page.getByText("No pillar draft for this week yet")).toBeVisible();
    },
  },
  {
    name: "week-pillar-edit",
    path: "/week",
    table: { ...filled, "GET /api/week": weekGet(pillarOnlyWeek) },
    act: async (page) => {
      await openTab(page, /Pillar/);
      await page.getByRole("button", { name: "Edit pillar" }).click();
      await expect(page.getByLabel("Pillar draft text")).toBeFocused();
    },
  },
  {
    name: "week-pillar-long",
    path: "/week",
    table: long,
    act: async (page) => {
      await openTab(page, /Pillar/);
      await expect(page.getByRole("button", { name: "Edit pillar" })).toBeVisible();
    },
  },
  {
    name: "week-schedule",
    path: "/week",
    table: filled,
    act: openSchedule,
  },
  {
    name: "week-schedule-day",
    path: "/week",
    table: filled,
    act: async (page) => {
      await openSchedule(page);
      await page.getByRole("tab", { name: /^Wednesday/ }).click();
      await page.getByRole("button", { name: "Add note for Wednesday LinkedIn post" }).click();
      await expect(page.getByLabel("Note for the rewrite")).toBeVisible();
    },
  },
  {
    name: "week-schedule-empty",
    path: "/week",
    table: empty,
    act: async (page) => {
      await openTab(page, /Schedule/);
      await expect(page.getByText("No posts for 2026-W49 yet")).toBeVisible();
    },
  },
  {
    name: "week-schedule-loading",
    path: "/week",
    settle: false,
    held: ["GET /api/week"],
    table: {
      ...filled,
      "GET /api/week": (route: Route) => {
        const week = new URL(route.request().url()).searchParams.get("week");
        if (!week) return { weeks: ["2026-W49", "2026-W48"] };
        return week === "2026-W49" ? filledWeek : hold();
      },
    },
    act: async (page) => {
      await openSchedule(page);
      await page.getByRole("button", { name: "Next week" }).click();
      await page.mouse.move(0, 0);
      await expect(page.getByText("Loading the schedule…").first()).toBeVisible();
    },
  },
  {
    name: "week-schedule-long",
    path: "/week",
    table: {
      ...long,
      "PATCH /api/week": fail(500, "Could not update post. The file weeks/2026-W49/days/2026-11-30/linkedin.md is locked by another program. Close it, then try again."),
    },
    act: async (page) => {
      await openSchedule(page);
      await page.getByRole("button", { name: "Mark reviewed: Monday LinkedIn post" }).click();
      await expect(page.getByText(/Could not update post/)).toBeVisible();
    },
  },
  {
    name: "week-schedule-post-error",
    path: "/week",
    table: {
      ...filled,
      "POST /api/week/regenerate": fail(502, "Could not regenerate post. No model answered. Check your keys in Settings, then try again."),
    },
    act: async (page) => {
      await openSchedule(page);
      await page.getByRole("button", { name: "Regenerate Monday LinkedIn post" }).click();
      await expect(page.getByText(/Could not regenerate post/)).toBeVisible();
    },
  },
  {
    name: "week-perf",
    path: "/week",
    table: filled,
    act: async (page) => {
      await openPerf(page);
      await expect(page.getByText("Your last 4 AI carousels averaged 1,200 reach.").first()).toBeVisible();
    },
  },
  {
    name: "week-perf-empty",
    path: "/week",
    table: empty,
    act: async (page) => {
      await openPerf(page);
      await expect(page.getByText("Not enough logged posts to rank angles")).toBeVisible();
    },
  },
  {
    name: "week-perf-below",
    path: "/week",
    table: { ...filled, "GET /api/perf": { ...perfBelow, loggedCount: 5, entries: perfRanked.entries } },
    act: async (page) => {
      await openPerf(page);
      await page.getByLabel("Reach, Wednesday LinkedIn").fill("1520");
      await page.getByLabel("Followers, Wednesday LinkedIn").fill("2321");
      await expect(page.getByText("1 row changed, not saved yet.")).toBeVisible();
    },
  },
  {
    name: "week-perf-loading",
    path: "/week",
    settle: false,
    table: { ...filled, "GET /api/perf": hold },
    act: async (page) => {
      await openTab(page, /Performance/);
      await expect(page.getByRole("status", { name: "Loading the performance log" })).toBeVisible();
    },
  },
  {
    name: "week-perf-error",
    path: "/week",
    table: { ...filled, "GET /api/perf": fail(500, "Could not read the performance log.") },
    act: async (page) => {
      await openTab(page, /Performance/);
      await expect(page.getByText(/Could not load the performance log/)).toBeVisible();
    },
  },
  {
    name: "week-perf-long",
    path: "/week",
    table: long,
    act: async (page) => {
      await openPerf(page);
      await page.getByText("Log a post from outside this week").click();
      await expect(page.getByLabel("Topic")).toBeVisible();
    },
  },
  {
    name: "week-perf-reset",
    path: "/week",
    table: filled,
    act: async (page) => {
      await openPerf(page);
      await page.getByRole("button", { name: "Reset log" }).click();
      await expect(page.getByRole("dialog", { name: "Reset the performance log?" })).toBeVisible();
    },
  },
];
