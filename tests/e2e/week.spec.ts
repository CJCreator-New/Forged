import { expect, test, type Locator, type Page, type Route } from "@playwright/test";
import { mockApi, type ApiTable } from "./helpers";
import {
  BRIEF_DATA,
  CHANNELS,
  DATES,
  FIXED_NOW,
  NEXT_WEEK,
  PILLAR_BODY,
  PREV_WEEK,
  RANKED,
  WEEK,
  baseTable,
  emptyWeek,
  fullWeek,
  perfState,
  post,
  postBody,
  weekGet,
  withPillar,
  type WeekStateFixture,
} from "./mocks/week";

type Calls = Awaited<ReturnType<typeof mockApi>>;

function gate() {
  let open!: () => void;
  const p = new Promise<void>((r) => (open = r));
  return { p, open };
}

async function setup(page: Page, table: ApiTable): Promise<Calls> {
  await page.clock.setFixedTime(FIXED_NOW);
  const calls = await mockApi(page, table);
  await page.goto("/week");
  await expect(page.getByRole("heading", { name: `Campaign brief (${WEEK})` })).toBeVisible();
  return calls;
}

function expectOnlyMocked(calls: Calls, table: ApiTable) {
  expect(calls.map((c) => c.key).filter((k) => !(k in table))).toEqual([]);
}

const bodiesOf = (calls: Calls, key: string) => calls.filter((c) => c.key === key).map((c) => c.body);

const tab = (page: Page, name: RegExp | string) => page.getByRole("tab", { name });
const panelAlert = (page: Page) => page.getByRole("alert").filter({ hasText: /\S/ });

function card(page: Page, date: string, channel: (typeof CHANNELS)[number], tag = "v1"): Locator {
  return page
    .locator("div")
    .filter({ hasText: postBody(date, channel, tag) })
    .filter({ has: page.getByLabel("edit_rating") })
    .last();
}

test.describe("week planner: brief and generation", () => {
  test("loads the current ISO week from the clock, with empty brief and disabled actions", async ({ page }) => {
    const table = baseTable(emptyWeek());
    const calls = await setup(page, table);

    await expect(page.getByRole("textbox", { name: "ISO Week (YYYY-Www)" })).toHaveValue(WEEK);
    await expect(page.getByText("0 / 21 posts")).toBeVisible();
    await expect(page.getByRole("button", { name: "Generate all" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Export ZIP" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Generate pillar & 21 posts" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Generate pillar only" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Generate 21 posts from pillar" })).toBeDisabled();
    await expect(page.getByLabel("Saved weeks")).toBeVisible();
    await expect(page.getByLabel("Saved weeks").locator("option")).toHaveText(["Select saved...", WEEK, PREV_WEEK]);

    await expect.poll(() => calls.map((c) => c.key)).toContain("GET /api/week");
    expect(calls.some((c) => c.key === "GET /api/perf")).toBe(false);
    expectOnlyMocked(calls, table);
  });

  test("loads the current week once, never asking for a week before it is known", async ({ page }) => {
    const urls: string[] = [];
    page.on("request", (req) => {
      const url = new URL(req.url());
      if (req.method() === "GET") urls.push(`${url.pathname}${url.search}`);
    });
    const calls = await setup(page, baseTable(emptyWeek()));
    await expect(page.getByLabel("Saved weeks")).toBeVisible();
    await expect.poll(() => calls.length).toBeGreaterThan(0);
    const count = (u: string) => urls.filter((x) => x === u).length;
    const navLoads = count("/api/voice");
    const states = count(`/api/week?week=${encodeURIComponent(WEEK)}`);
    expect(states).toBeGreaterThan(0);
    expect(urls.filter((u) => u.startsWith("/api/week?") && u !== `/api/week?week=${encodeURIComponent(WEEK)}`)).toEqual([]);
    expect(count("/api/week")).toBe(states + navLoads);
  });

  test("brief inputs and generation stay disabled until the week's saved brief loads", async ({ page }) => {
    const hold = gate();
    const serve = weekGet({ [WEEK]: withPillar() });
    await page.clock.setFixedTime(FIXED_NOW);
    const calls = await mockApi(page, {
      ...baseTable(withPillar()),
      "GET /api/week": async (route: Route) => {
        if (new URL(route.request().url()).searchParams.get("week")) await hold.p;
        return serve(route);
      },
    });
    await page.goto("/week");
    await expect(page.getByRole("heading", { name: `Campaign brief (${WEEK})` })).toBeVisible();
    await expect(page.getByLabel("Campaign goal *")).toBeDisabled();
    await expect(page.getByLabel("Key points (one per line)")).toBeDisabled();
    await expect(page.getByRole("button", { name: "Generate 21 posts from pillar" })).toBeDisabled();
    hold.open();
    await expect(page.getByLabel("Campaign goal *")).toBeEnabled();
    await expect(page.getByLabel("Campaign goal *")).toHaveValue(BRIEF_DATA.goal);
    await expect(page.getByRole("button", { name: "Generate 21 posts from pillar" })).toBeEnabled();
    expect(calls.some((c) => c.key === "POST /api/week")).toBe(false);
  });

  test("a saved brief pre-fills the form", async ({ page }) => {
    const table = baseTable(withPillar());
    await setup(page, table);
    await expect(page.getByLabel("Campaign goal *")).toHaveValue(BRIEF_DATA.goal);
    await expect(page.getByLabel("Audience")).toHaveValue(BRIEF_DATA.audience);
    await expect(page.getByLabel("Topic / theme")).toHaveValue(BRIEF_DATA.topic);
    await expect(page.getByLabel("Angle")).toHaveValue(BRIEF_DATA.angle);
    await expect(page.getByLabel("Key points (one per line)")).toHaveValue(BRIEF_DATA.key_points.join("\n"));
    await expect(page.getByLabel("CTA")).toHaveValue(BRIEF_DATA.cta);
    await expect(page.getByLabel("Link")).toHaveValue(BRIEF_DATA.link);
    await expect(page.getByLabel("Format")).toHaveValue("text");
    await expect(page.getByRole("button", { name: "Generate 21 posts from pillar" })).toBeEnabled();
  });

  test("generate all: exact request body, loading state, then reload and success", async ({ page }) => {
    let generated = false;
    const hold = gate();
    const table: ApiTable = {
      ...baseTable(() => (generated ? fullWeek() : emptyWeek())),
      "POST /api/week": async () => {
        await hold.p;
        generated = true;
        return { ok: true };
      },
    };
    const calls = await setup(page, table);

    await page.getByLabel("Campaign goal *").fill("  Help ops leaders  ");
    await page.getByLabel("Audience").fill("Ops managers");
    await page.getByLabel("Topic / theme").fill("AI Ops");
    await page.getByLabel("Angle").fill("Handoffs");
    await page.getByLabel("Key points (one per line)").fill(" First point \n\n Second point ");
    await page.getByLabel("CTA").fill("Where does it break?");
    await page.getByLabel("Link").fill("https://example.com");
    await page.getByLabel("Format").selectOption("carousel");
    await page.getByLabel("Length").selectOption("long");
    await page.getByLabel("Require manual review before export (healthcare / HR topics)").check();

    await page.getByRole("button", { name: "Generate pillar & 21 posts" }).click();
    await expect(page.getByRole("button", { name: "Generating week..." })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Generating...", exact: true })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Load" })).toBeDisabled();
    hold.open();

    await expect(page.getByRole("status").filter({ hasText: "Pillar draft and 21 posts generated." })).toBeVisible();
    await expect(page.getByText("21 / 21 posts")).toBeVisible();
    expect(bodiesOf(calls, "POST /api/week")).toEqual([
      {
        week: WEEK,
        action: "all",
        brief: {
          goal: "Help ops leaders",
          audience: "Ops managers",
          topic: "AI Ops",
          angle: "Handoffs",
          key_points: ["First point", "Second point"],
          cta: "Where does it break?",
          link: "https://example.com",
          format: "carousel",
          review_required: true,
        },
        format: "carousel",
        length: "long",
        reviewRequired: true,
      },
    ]);
    expectOnlyMocked(calls, table);
  });

  test("generate pillar only sends the minimal brief; posts-from-pillar sends no brief", async ({ page }) => {
    let state: WeekStateFixture = emptyWeek();
    const table: ApiTable = {
      ...baseTable(() => state),
      "POST /api/week": (_r: Route, body: unknown) => {
        state = (body as { action: string }).action === "pillar" ? withPillar() : fullWeek();
        return { ok: true };
      },
    };
    const calls = await setup(page, table);

    await page.getByLabel("Campaign goal *").fill("Goal only");
    await page.getByRole("button", { name: "Generate pillar only" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Pillar draft generated and saved to pillar.md." })).toBeVisible();

    await tab(page, "Pillar").click();
    await page.getByRole("button", { name: "Generate 21 posts from pillar" }).click();
    await expect(page.getByRole("status").filter({ hasText: "21 posts generated from pillar.md." })).toBeVisible();

    expect(bodiesOf(calls, "POST /api/week")).toEqual([
      { week: WEEK, action: "pillar", brief: { goal: "Goal only", format: "text", review_required: false }, format: "text", length: "medium", reviewRequired: false },
      { week: WEEK, action: "posts", format: "text", length: "medium", reviewRequired: false },
    ]);
  });

  test("generation failure shows the API error and keeps the form", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(emptyWeek()),
      "POST /api/week": (route: Route) => route.fulfill({ status: 502, json: { error: "All models failed. Try again later." } }),
    };
    await setup(page, table);
    await page.getByLabel("Campaign goal *").fill("Goal");
    await page.getByRole("button", { name: "Generate all" }).click();
    await expect(panelAlert(page)).toHaveText("All models failed. Try again later.");
    await expect(page.getByLabel("Campaign goal *")).toHaveValue("Goal");
    await expect(page.getByRole("button", { name: "Generate all" })).toBeEnabled();
  });

  test("generation failure without an error field falls back to a generic message", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(emptyWeek()),
      "POST /api/week": (route: Route) => route.fulfill({ status: 500, body: "oops" }),
    };
    await setup(page, table);
    await page.getByLabel("Campaign goal *").fill("Goal");
    await page.getByRole("button", { name: "Generate all" }).click();
    await expect(panelAlert(page)).toHaveText("Generation failed.");
  });

  test("a whitespace-only goal keeps generation disabled", async ({ page }) => {
    await setup(page, baseTable(emptyWeek()));
    await page.getByLabel("Campaign goal *").fill("   ");
    await expect(page.getByRole("button", { name: "Generate all" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Generate pillar only" })).toBeDisabled();
  });
});

test.describe("week planner: week selector", () => {
  test("Prev / Next / saved-week select / Load fetch the right week", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(emptyWeek()),
      "GET /api/week": weekGet({ [WEEK]: emptyWeek(), [PREV_WEEK]: withPillar(PREV_WEEK) }),
    };
    const calls = await setup(page, table);
    const weekGets = () =>
      calls.filter((c) => c.key === "GET /api/week").length;

    await page.getByRole("button", { name: "Prev", exact: true }).click();
    await expect(page.getByRole("heading", { name: `Campaign brief (${PREV_WEEK})` })).toBeVisible();
    await expect(page.getByLabel("Campaign goal *")).toHaveValue(BRIEF_DATA.goal);
    await expect(page.getByRole("textbox", { name: "ISO Week (YYYY-Www)" })).toHaveValue(PREV_WEEK);

    await page.getByRole("button", { name: "Next", exact: true }).click();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByRole("heading", { name: `Campaign brief (${NEXT_WEEK})` })).toBeVisible();
    await expect(page.getByLabel("Campaign goal *")).toHaveValue("");

    await page.getByLabel("Saved weeks").selectOption(WEEK);
    await expect(page.getByRole("heading", { name: `Campaign brief (${WEEK})` })).toBeVisible();

    const before = weekGets();
    await page.getByRole("button", { name: "Load" }).click();
    await expect.poll(weekGets).toBeGreaterThan(before);
  });

  test("an invalid week shows a format error and does not navigate", async ({ page }) => {
    await setup(page, baseTable(emptyWeek()));
    await page.getByRole("textbox", { name: "ISO Week (YYYY-Www)" }).fill("2026-48");
    await page.getByRole("button", { name: "Load" }).click();
    await expect(panelAlert(page)).toHaveText("Week must be in YYYY-Www format (for example 2026-W48).");
    await expect(page.getByRole("heading", { name: `Campaign brief (${WEEK})` })).toBeVisible();

    await page.getByRole("textbox", { name: "ISO Week (YYYY-Www)" }).fill("2026-W54");
    await page.getByRole("textbox", { name: "ISO Week (YYYY-Www)" }).press("Enter");
    await expect(panelAlert(page)).toHaveText("Week must be in YYYY-Www format (for example 2026-W48).");
  });

  test("a failed week load shows the API error", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(emptyWeek()),
      "GET /api/week": async (route: Route) => {
        const w = new URL(route.request().url()).searchParams.get("week");
        if (!w) return { weeks: [] };
        return route.fulfill({ status: 400, json: { error: "Week folder is unreadable." } });
      },
    };
    await page.clock.setFixedTime(FIXED_NOW);
    await mockApi(page, table);
    await page.goto("/week");
    await expect(panelAlert(page)).toHaveText("Week folder is unreadable.");
    await expect(page.getByLabel("Saved weeks")).toHaveCount(0);
  });
});

test.describe("week planner: pillar", () => {
  test("no pillar yet: hint text and save disabled", async ({ page }) => {
    await setup(page, baseTable(emptyWeek()));
    await tab(page, "Pillar").click();
    await expect(page.getByText("No pillar.md saved for this week yet. Generate one in Brief or write it below.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Save pillar.md" })).toBeDisabled();
  });

  test("edit and save pillar.md: PATCH body, status and reload", async ({ page }) => {
    let pillar = PILLAR_BODY;
    const table: ApiTable = {
      ...baseTable(() => ({ ...withPillar(), pillar: { ...withPillar().pillar!, body: pillar } })),
      "PATCH /api/week": (_r: Route, body: unknown) => {
        pillar = (body as { pillar: string }).pillar;
        return { ok: true };
      },
    };
    const calls = await setup(page, table);
    await tab(page, "Pillar").click();
    await expect(page.getByText(`Saved at content/weeks/${WEEK}/pillar.md`)).toBeVisible();
    await expect(page.getByText("openrouter:test/model:free")).toBeVisible();
    const editor = page.getByLabel("Pillar draft content");
    await expect(editor).toHaveValue(PILLAR_BODY);

    await editor.fill("Edited pillar text.");
    await page.getByRole("button", { name: "Save pillar.md" }).click();
    await expect.poll(() => bodiesOf(calls, "PATCH /api/week").length).toBe(1);
    await expect.poll(() => calls.filter((c) => c.key === "GET /api/week").length).toBeGreaterThanOrEqual(3);
    await expect(page.getByRole("button", { name: "Save pillar.md" })).toBeEnabled();
    await expect(page.getByRole("status").filter({ hasText: "Saved pillar.md." })).toBeVisible();
    expect(bodiesOf(calls, "PATCH /api/week")).toEqual([{ week: WEEK, pillar: "Edited pillar text." }]);
    await expect(editor).toHaveValue("Edited pillar text.");

    await editor.fill("Second edit.");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect.poll(() => bodiesOf(calls, "PATCH /api/week").length).toBe(2);
    expect(bodiesOf(calls, "PATCH /api/week")[1]).toEqual({ week: WEEK, pillar: "Second edit." });
  });

  test("pillar save failure shows the error", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(withPillar()),
      "PATCH /api/week": (route: Route) => route.fulfill({ status: 400, json: { error: "Pillar is too long." } }),
    };
    await setup(page, table);
    await tab(page, "Pillar").click();
    await page.getByRole("button", { name: "Save pillar.md" }).click();
    await expect(panelAlert(page)).toHaveText("Pillar is too long.");
  });
});

test.describe("week planner: schedule and post cards", () => {
  test("empty schedule shows the empty state and links back to Brief", async ({ page }) => {
    await setup(page, baseTable(emptyWeek()));
    await tab(page, "Schedule (21)").click();
    await expect(page.getByRole("heading", { name: `7-day schedule (${WEEK})` })).toBeVisible();
    await expect(page.getByText(/No posts generated for\s+2026-W48\s+yet/)).toBeVisible();
    await expect(page.getByText("No post generated for this slot yet.")).toHaveCount(21);
    await page.getByRole("button", { name: "Go to Brief" }).click();
    await expect(tab(page, "Brief")).toHaveAttribute("aria-selected", "true");
  });

  test("full week: 7 day headings, 21 cards with status, format, length and lint", async ({ page }) => {
    const longBody = "x".repeat(300);
    const state = fullWeek({
      [`${DATES[0]}|linkedin`]: { status: "reviewed" },
      [`${DATES[0]}|instagram`]: { status: "exported", format: "carousel", length: "short" },
      [`${DATES[0]}|facebook`]: { status: "rendered", lint: { hard: [{ id: "H2", message: "Em dash found." }], soft: [] } },
      [`${DATES[1]}|linkedin`]: { lint: { hard: [], soft: ["S1: AI-tell word", { id: "S3", message: "Two questions." }] } },
      [`${DATES[1]}|instagram`]: { status: "weird-value" },
    });
    state.days[2].posts[0].body = longBody;
    await setup(page, baseTable(state));
    await expect(page.getByText("21 / 21 posts")).toBeVisible();
    await tab(page, "Schedule (21)").click();

    for (const [i, heading] of ["Mon, Nov 23", "Tue, Nov 24", "Wed, Nov 25", "Thu, Nov 26", "Fri, Nov 27", "Sat, Nov 28", "Sun, Nov 29"].entries()) {
      await expect(page.getByRole("heading", { name: `Day ${i + 1} · ${heading} (${DATES[i]})` })).toBeVisible();
    }
    await expect(page.getByRole("button", { name: "Regenerate" })).toHaveCount(21);

    const li = card(page, DATES[0], "linkedin");
    await expect(li.getByText("reviewed", { exact: true })).toBeVisible();
    await expect(li.getByRole("button", { name: "Mark reviewed" })).toHaveCount(0);
    await expect(li.getByText("Passed", { exact: true })).toBeVisible();

    const ig = card(page, DATES[0], "instagram");
    await expect(ig.getByText("exported", { exact: true })).toBeVisible();
    await expect(ig.getByText("carousel", { exact: true })).toBeVisible();
    await expect(ig.getByText("short", { exact: true })).toBeVisible();

    const fb = card(page, DATES[0], "facebook");
    await expect(fb.getByText("rendered", { exact: true })).toBeVisible();
    await expect(fb.getByText("1 hard fail")).toBeVisible();
    await expect(fb.getByText("H2: Em dash found.")).toBeVisible();

    const warn = card(page, DATES[1], "linkedin");
    await expect(warn.getByText("Passed (2 warnings)")).toBeVisible();
    await expect(warn.getByText("S1: AI-tell word")).toBeVisible();
    await expect(warn.getByText("S3: Two questions.")).toBeVisible();

    const unknown = card(page, DATES[1], "instagram");
    await expect(unknown.getByText("draft", { exact: true })).toBeVisible();
    await expect(unknown.getByRole("button", { name: "Mark reviewed" })).toBeVisible();

    await expect(page.getByText(`${"x".repeat(220)}...`)).toBeVisible();
    await page.getByRole("button", { name: "Show full post" }).click();
    await expect(page.getByText(longBody, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Show less" }).click();
    await expect(page.getByText(`${"x".repeat(220)}...`)).toBeVisible();
  });

  test("regenerate one post: request body with note, reload, only that card changes", async ({ page }) => {
    let regenerated = false;
    const target = { date: DATES[3], channel: "instagram" as const };
    const table: ApiTable = {
      ...baseTable(() => fullWeek({}, regenerated ? { [`${target.date}|${target.channel}`]: "v2" } : {})),
      "POST /api/week/regenerate": () => {
        regenerated = true;
        return { ok: true };
      },
    };
    const calls = await setup(page, table);
    await tab(page, "Schedule (21)").click();

    const c = card(page, target.date, target.channel);
    await c.getByRole("button", { name: "+ Note" }).click();
    await c.getByLabel("Optional regeneration note").fill("  shorter hook  ");
    await expect(c.getByRole("button", { name: "Hide note" })).toBeVisible();
    await c.getByRole("button", { name: "Regenerate" }).click();

    const updated = card(page, target.date, target.channel, "v2");
    await expect(updated.getByRole("status")).toHaveText("Post regenerated.");
    await expect(updated.getByLabel("Optional regeneration note")).toHaveCount(0);
    expect(bodiesOf(calls, "POST /api/week/regenerate")).toEqual([
      { week: WEEK, date: target.date, channel: target.channel, feedback: "shorter hook" },
    ]);
    for (const date of DATES) {
      for (const ch of CHANNELS) {
        if (date === target.date && ch === target.channel) continue;
        await expect(page.getByText(postBody(date, ch, "v1"))).toHaveCount(1);
      }
    }
    await expect(page.getByText(postBody(target.date, target.channel, "v1"))).toHaveCount(0);
  });

  test("regenerate without a note omits feedback; failure shows the card error", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      "POST /api/week/regenerate": (route: Route) => route.fulfill({ status: 500, json: { error: "Model timed out." } }),
    };
    const calls = await setup(page, table);
    await tab(page, "Schedule (21)").click();
    const c = card(page, DATES[0], "linkedin");
    await c.getByRole("button", { name: "Regenerate" }).click();
    await expect(c.getByRole("alert")).toHaveText("Model timed out.");
    expect(bodiesOf(calls, "POST /api/week/regenerate")).toEqual([{ week: WEEK, date: DATES[0], channel: "linkedin" }]);
  });

  test("regenerate shows a busy state and disables the card's controls", async ({ page }) => {
    const hold = gate();
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      "POST /api/week/regenerate": async () => {
        await hold.p;
        return { ok: true };
      },
    };
    await setup(page, table);
    await tab(page, "Schedule (21)").click();
    const c = card(page, DATES[0], "linkedin");
    await c.getByRole("button", { name: "Regenerate" }).click();
    await expect(c.getByRole("button", { name: "Regenerating..." })).toBeDisabled();
    await expect(c.getByRole("button", { name: "Export" })).toBeDisabled();
    await expect(c.getByLabel("edit_rating")).toBeDisabled();
    await expect(c.getByLabel("review_required")).toBeDisabled();
    await expect(card(page, DATES[0], "facebook").getByRole("button", { name: "Regenerate" })).toBeEnabled();
    hold.open();
    await expect(c.getByRole("status")).toHaveText("Post regenerated.");
  });

  test("regenerate on a reviewed post explains it was kept and does not refetch", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      "POST /api/week/regenerate": () => ({ ok: true, result: { skipped: true, notes: ["skipped_reviewed"] } }),
    };
    const calls = await setup(page, table);
    await tab(page, "Schedule (21)").click();
    const c = card(page, DATES[0], "linkedin");
    const before = calls.filter((x) => x.key.startsWith("GET /api/week?")).length;
    await c.getByRole("button", { name: "Regenerate" }).click();
    await expect(c.getByRole("status")).toHaveText("Not regenerated: this post is already reviewed or exported, so it was kept as is.");
    expect(calls.filter((x) => x.key.startsWith("GET /api/week?")).length).toBe(before);
  });

  test("generating posts reports how many reviewed posts were kept", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      "POST /api/week": () => ({ ok: true, action: "posts", skipped: 2 }),
    };
    await setup(page, table);
    await tab(page, "Pillar").click();
    await page.getByRole("button", { name: "Generate 21 posts from pillar" }).click();
    await expect(page.getByRole("status").filter({ hasText: "21 posts generated from pillar.md. Kept 2 reviewed or exported post(s) unchanged." })).toBeVisible();
  });

  test("edit rating: maps 1-5 to the API enum, clears, and shows the saved rating", async ({ page }) => {
    const target = { date: DATES[2], channel: "facebook" as const };
    const table: ApiTable = {
      ...baseTable(fullWeek({ [`${DATES[0]}|linkedin`]: { edit_rating: "light" } })),
      "PATCH /api/week": (_r: Route, body: unknown) => {
        const b = body as { date: string; channel: (typeof CHANNELS)[number]; edit_rating?: string | null };
        return { ok: true, post: { ...post(b.date, b.channel, { edit_rating: b.edit_rating ?? undefined }) } };
      },
    };
    const calls = await setup(page, table);
    await tab(page, "Schedule (21)").click();

    await expect(card(page, DATES[0], "linkedin").getByLabel("edit_rating")).toHaveValue("3");

    const c = card(page, target.date, target.channel);
    const select = c.getByLabel("edit_rating");
    await expect(select).toHaveValue("");
    await expect(select.locator("option")).toHaveText([
      "Rate 1–5...", "1 — Heavy rewrite", "2 — Major edits", "3 — Light edits", "4 — Minor tweak", "5 — Ready as-is",
    ]);

    await select.selectOption("4");
    await expect(c.getByRole("status")).toHaveText("Saved rating (4/5).");
    await expect(select).toHaveValue("5");
    await select.selectOption("3");
    await expect(c.getByRole("status")).toHaveText("Saved rating (3/5).");
    await select.selectOption("1");
    await expect(c.getByRole("status")).toHaveText("Saved rating (1/5).");
    await select.selectOption("");
    await expect(c.getByRole("status")).toHaveText("Cleared rating.");

    expect(bodiesOf(calls, "PATCH /api/week")).toEqual([
      { week: WEEK, date: target.date, channel: target.channel, edit_rating: "as-is" },
      { week: WEEK, date: target.date, channel: target.channel, edit_rating: "light" },
      { week: WEEK, date: target.date, channel: target.channel, edit_rating: "rewrite" },
      { week: WEEK, date: target.date, channel: target.channel, edit_rating: null },
    ]);
  });

  test("mark reviewed and toggle review_required update the card", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      "PATCH /api/week": (_r: Route, body: unknown) => {
        const b = body as Record<string, unknown> & { date: string; channel: (typeof CHANNELS)[number] };
        const extra: Record<string, unknown> = {};
        if ("status" in b) extra.status = b.status;
        if ("review_required" in b) extra.review_required = b.review_required;
        return { ok: true, post: post(b.date, b.channel, extra) };
      },
    };
    const calls = await setup(page, table);
    await tab(page, "Schedule (21)").click();
    const c = card(page, DATES[4], "linkedin");

    await c.getByRole("button", { name: "Mark reviewed" }).click();
    await expect(c.getByRole("status")).toHaveText("Marked reviewed.");
    await expect(c.getByText("reviewed", { exact: true })).toBeVisible();
    await expect(c.getByRole("button", { name: "Mark reviewed" })).toHaveCount(0);

    await c.getByLabel("review_required").click();
    await expect(c.getByRole("status")).toHaveText("Review required.");
    await expect(c.getByLabel("review_required")).toBeChecked();
    await c.getByLabel("review_required").click();
    await expect(c.getByRole("status")).toHaveText("Review optional.");

    expect(bodiesOf(calls, "PATCH /api/week")).toEqual([
      { week: WEEK, date: DATES[4], channel: "linkedin", status: "reviewed" },
      { week: WEEK, date: DATES[4], channel: "linkedin", review_required: true },
      { week: WEEK, date: DATES[4], channel: "linkedin", review_required: false },
    ]);
  });

  test("review_required flips at once while a slow PATCH is in flight", async ({ page }) => {
    const hold = gate();
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      "PATCH /api/week": async (_r: Route, body: unknown) => {
        await hold.p;
        const b = body as { date: string; channel: (typeof CHANNELS)[number]; review_required: boolean };
        return { ok: true, post: post(b.date, b.channel, { review_required: b.review_required }) };
      },
    };
    const calls = await setup(page, table);
    await tab(page, "Schedule (21)").click();
    const c = card(page, DATES[2], "instagram");
    const box = c.getByLabel("review_required");

    await expect(box).not.toBeChecked();
    await box.click();
    await expect(box).toBeChecked();
    await expect(box).toBeDisabled();
    await expect(c.getByRole("status")).toHaveCount(0);
    hold.open();
    await expect(c.getByRole("status")).toHaveText("Review required.");
    await expect(box).toBeChecked();
    await expect(box).toBeEnabled();
    expect(bodiesOf(calls, "PATCH /api/week")).toEqual([{ week: WEEK, date: DATES[2], channel: "instagram", review_required: true }]);
  });

  test("a failed review_required PATCH rolls the checkbox back and shows the error", async ({ page }) => {
    const hold = gate();
    const table: ApiTable = {
      ...baseTable(fullWeek({ [`${DATES[3]}|facebook`]: { review_required: true } })),
      "PATCH /api/week": async (route: Route) => {
        await hold.p;
        await route.fulfill({ status: 409, json: { error: "Post changed on disk." } });
      },
    };
    const calls = await setup(page, table);
    await tab(page, "Schedule (21)").click();
    const c = card(page, DATES[3], "facebook");
    const box = c.getByLabel("review_required");

    await expect(box).toBeChecked();
    await box.click();
    await expect(box).not.toBeChecked();
    hold.open();
    await expect(c.getByRole("alert")).toHaveText("Post changed on disk.");
    await expect(box).toBeChecked();
    await expect(box).toBeEnabled();
    expect(bodiesOf(calls, "PATCH /api/week")).toEqual([{ week: WEEK, date: DATES[3], channel: "facebook", review_required: false }]);
  });

  test("Export is disabled with the hard fails as its description, and enabled on a clean card", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(
        fullWeek({ [`${DATES[1]}|facebook`]: { lint: { hard: [{ id: "H2", message: "Em dash found." }, "H1: Emoji found."], soft: ["S1: AI-tell word"] } } }),
      ),
      "POST /api/export/post": { ok: true, markdown: "# exported post\n" },
    };
    const calls = await setup(page, table);
    await tab(page, "Schedule (21)").click();

    const bad = card(page, DATES[1], "facebook");
    const badExport = bad.getByRole("button", { name: "Export" });
    await expect(badExport).toBeDisabled();
    await expect(badExport).toHaveAccessibleDescription("2 hard fails H2: Em dash found. H1: Emoji found.");
    await expect(bad.getByRole("button", { name: "Regenerate" })).toBeEnabled();

    const clean = card(page, DATES[1], "linkedin");
    const cleanExport = clean.getByRole("button", { name: "Export" });
    await expect(cleanExport).toBeEnabled();
    await expect(cleanExport).not.toHaveAttribute("aria-describedby");
    await expect(cleanExport).toHaveAccessibleDescription("");
    expect(bodiesOf(calls, "POST /api/export/post")).toEqual([]);
  });

  test("post PATCH failure shows the card error", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      "PATCH /api/week": (route: Route) => route.fulfill({ status: 409, json: { error: "Post changed on disk." } }),
    };
    await setup(page, table);
    await tab(page, "Schedule (21)").click();
    const c = card(page, DATES[0], "linkedin");
    await c.getByRole("button", { name: "Mark reviewed" }).click();
    await expect(c.getByRole("alert")).toHaveText("Post changed on disk.");
  });

  test("export one post: request body, markdown download, status becomes exported", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      "POST /api/export/post": { ok: true, markdown: "# exported post\n" },
    };
    const calls = await setup(page, table);
    await tab(page, "Schedule (21)").click();
    const c = card(page, DATES[5], "facebook");

    const download = page.waitForEvent("download");
    await c.getByRole("button", { name: "Export" }).click();
    const d = await download;
    expect(d.suggestedFilename()).toBe(`${DATES[5]}-facebook.md`);
    await expect(c.getByRole("status")).toHaveText("Exported as markdown.");
    await expect(c.getByText("exported", { exact: true })).toBeVisible();
    expect(bodiesOf(calls, "POST /api/export/post")).toEqual([{ week: WEEK, date: DATES[5], channel: "facebook", scope: "week" }]);
  });

  test("blocked post export lists every reason", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      "POST /api/export/post": (route: Route) =>
        route.fulfill({ status: 422, json: { error: "Export blocked.", reasons: ["H1: Emoji found.", "Review required before export."] } }),
    };
    await setup(page, table);
    await tab(page, "Schedule (21)").click();
    const c = card(page, DATES[0], "instagram");
    await c.getByRole("button", { name: "Export" }).click();
    await expect(c.getByRole("alert")).toHaveText("H1: Emoji found. Review required before export.");
    await expect(c.getByText("draft", { exact: true })).toBeVisible();
  });
});

test.describe("week planner: ZIP export", () => {
  test("downloads <week>.zip and reports success", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      [`POST /api/export/${WEEK}`]: (route: Route) =>
        route.fulfill({ status: 200, contentType: "application/zip", body: Buffer.from("PK\u0003\u0004zip") }),
    };
    const calls = await setup(page, table);
    await expect(page.getByRole("button", { name: "Export ZIP" })).toBeEnabled();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export ZIP" }).click();
    expect((await download).suggestedFilename()).toBe(`${WEEK}.zip`);
    await expect(page.getByRole("status").filter({ hasText: `Downloaded ${WEEK}.zip.` })).toBeVisible();
    expect(calls.filter((c) => c.key === `POST /api/export/${WEEK}`)).toHaveLength(1);
  });

  test("blocked ZIP export shows the reasons; error-only response shows the error", async ({ page }) => {
    let mode: "reasons" | "error" = "reasons";
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      [`POST /api/export/${WEEK}`]: (route: Route) =>
        route.fulfill(
          mode === "reasons"
            ? { status: 422, json: { reasons: ["2026-11-23 linkedin: H2 em dash.", "2026-11-24 facebook: review required."] } }
            : { status: 404, json: { error: "Week not found." } },
        ),
    };
    await setup(page, table);
    await page.getByRole("button", { name: "Export ZIP" }).click();
    await expect(panelAlert(page)).toHaveText("2026-11-23 linkedin: H2 em dash. 2026-11-24 facebook: review required.");
    mode = "error";
    await page.getByRole("button", { name: "Export ZIP" }).click();
    await expect(panelAlert(page)).toHaveText("Week not found.");
  });

  test("shows a busy label while the ZIP is built", async ({ page }) => {
    const hold = gate();
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      [`POST /api/export/${WEEK}`]: async (route: Route) => {
        await hold.p;
        return route.fulfill({ status: 200, contentType: "application/zip", body: "PK" });
      },
    };
    await setup(page, table);
    await page.getByRole("button", { name: "Export ZIP" }).click();
    await expect(page.getByRole("button", { name: "Exporting ZIP..." })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Generate all" })).toBeDisabled();
    hold.open();
    await expect(page.getByRole("button", { name: "Export ZIP" })).toBeEnabled();
  });
});

test.describe("week planner: performance panel", () => {
  const perfTab = (page: Page) => tab(page, "Performance");

  test("below threshold: count, remaining, progress, reset disabled", async ({ page }) => {
    const table = baseTable(fullWeek(), perfState({ loggedCount: 15 }));
    const calls = await setup(page, table);
    await perfTab(page).click();
    await expect(page.getByRole("heading", { name: "Performance loop" })).toBeVisible();
    await expect(page.getByText("15 / 20 posts logged")).toBeVisible();
    await expect(page.getByText("5 more logged posts needed before angle ranking turns on.")).toBeVisible();
    await expect(page.getByRole("progressbar", { name: "Performance loop progress" })).toHaveAttribute("aria-valuenow", "75");
    await expect(page.getByText("Ranking active")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Reset Log" })).toBeEnabled();
    await expect.poll(() => calls.some((c) => c.key === "GET /api/perf")).toBe(true);
    expect(calls.find((c) => c.key === "GET /api/perf")).toBeTruthy();
  });

  test("one post short uses the singular; zero logged disables reset", async ({ page }) => {
    let logged = 19;
    const table: ApiTable = { ...baseTable(fullWeek()), "GET /api/perf": () => perfState({ loggedCount: logged }) };
    await setup(page, table);
    await perfTab(page).click();
    await expect(page.getByText("1 more logged post needed before angle ranking turns on.")).toBeVisible();
    logged = 0;
    await tab(page, "Brief").click();
    await perfTab(page).click();
    await expect(page.getByText("0 / 20 posts logged")).toBeVisible();
    await expect(page.getByRole("button", { name: "Reset Log" })).toBeDisabled();
  });

  test("ranked state lists angles in order with reasons, reach and counts", async ({ page }) => {
    await setup(page, baseTable(fullWeek(), perfState({ active: true, loggedCount: 24, ranked: RANKED })));
    await perfTab(page).click();
    await expect(page.getByText("Ranking active")).toBeVisible();
    await expect(page.getByText("Angle ranking is active based on your logged reach and edit ratings.")).toBeVisible();
    await expect(page.getByRole("progressbar", { name: "Performance loop progress" })).toHaveAttribute("aria-valuenow", "100");
    await expect(page.getByRole("heading", { name: "Ranked angle insights" })).toBeVisible();
    const items = page.getByRole("listitem").filter({ hasText: "avg reach" });
    await expect(items).toHaveCount(2);
    await expect(items.nth(0)).toContainText("#1 AI Ops (carousel)");
    await expect(items.nth(0)).toContainText(RANKED[0].reason);
    await expect(items.nth(0)).toContainText("1,200 avg reach");
    await expect(items.nth(0)).toContainText("4 posts");
    await expect(items.nth(1)).toContainText("#2 HR (text)");
    await expect(items.nth(1)).toContainText("640 avg reach");
  });

  test("active with no qualifying group shows the min-group note", async ({ page }) => {
    await setup(page, baseTable(fullWeek(), perfState({ active: true, loggedCount: 20, ranked: [] })));
    await perfTab(page).click();
    await expect(page.getByText("No topic + format pair has at least 3 logged posts yet.")).toBeVisible();
  });

  test("loop switched off in settings", async ({ page }) => {
    await setup(page, baseTable(fullWeek(), perfState({ enabled: false, loggedCount: 3 })));
    await perfTab(page).click();
    await expect(page.getByText("Performance loop is turned off in Settings.")).toBeVisible();
  });

  test("endpoint unavailable: explanation, buttons disabled", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      "GET /api/perf": (route: Route) => route.fulfill({ status: 500, json: { error: "boom" } }),
    };
    await setup(page, table);
    await perfTab(page).click();
    await expect(page.getByText("Performance endpoint (/api/perf) is not available right now. Week planning still works normally.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Log metrics" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Reset Log" })).toBeDisabled();
  });

  test("reset: DELETE, refetch, success status", async ({ page }) => {
    let logged = 7;
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      "GET /api/perf": () => perfState({ loggedCount: logged }),
      "DELETE /api/perf": () => {
        logged = 0;
        return { ok: true, entries: [] };
      },
    };
    const calls = await setup(page, table);
    await perfTab(page).click();
    await expect(page.getByText("7 / 20 posts logged")).toBeVisible();
    await page.getByRole("button", { name: "Reset Log" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Performance log reset." })).toBeVisible();
    await expect(page.getByText("0 / 20 posts logged")).toBeVisible();
    expect(calls.filter((c) => c.key === "DELETE /api/perf")).toHaveLength(1);
  });

  test("reset failure shows the error", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(fullWeek(), perfState({ loggedCount: 3 })),
      "DELETE /api/perf": (route: Route) => route.fulfill({ status: 500, json: { error: "Log is locked." } }),
    };
    await setup(page, table);
    await perfTab(page).click();
    await page.getByRole("button", { name: "Reset Log" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Log is locked." })).toBeVisible();
  });

  test("log metrics for a selected post sends the strict payload", async ({ page }) => {
    let logged = 2;
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      "GET /api/perf": () => perfState({ loggedCount: logged }),
      "POST /api/perf": () => {
        logged = 3;
        return { ok: true };
      },
    };
    const calls = await setup(page, table);
    await perfTab(page).click();
    await page.getByRole("button", { name: "Log metrics" }).click();
    await expect(page.getByRole("button", { name: "Hide metrics form" })).toBeVisible();

    const postSelect = page.getByLabel("Post (optional)");
    await expect(postSelect.locator("option")).toHaveCount(22);
    await postSelect.selectOption({ label: `${DATES[1]} · instagram (text)` });
    await expect(page.getByLabel("Topic (for angle ranking)")).toHaveCount(0);
    await page.getByLabel("Reach").fill("1200");
    await page.getByLabel("Followers").fill("540");
    await page.getByRole("button", { name: "Save metrics" }).click();

    await expect(page.getByRole("status").filter({ hasText: "Metrics logged." })).toBeVisible();
    await expect(page.getByText("3 / 20 posts logged")).toBeVisible();
    await expect(page.getByLabel("Reach")).toHaveValue("");
    for (const dead of ["Likes", "Comments", "Shares"]) await expect(page.getByLabel(dead)).toHaveCount(0);
    expect(bodiesOf(calls, "POST /api/perf")).toEqual([
      { post_id: `${DATES[1]}-instagram`, date: DATES[1], platform: "instagram", topic: "AI Ops", format: "text", reach: 1200, followers: 540 },
    ]);
  });

  test("manual metrics entry uses today's date from the clock and the manual fields", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(emptyWeek()),
      "POST /api/perf": { ok: true },
    };
    const calls = await setup(page, table);
    await perfTab(page).click();
    await page.getByRole("button", { name: "Log metrics" }).click();
    await expect(page.getByLabel("Post (optional)").locator("option")).toHaveText(["General / manual entry"]);
    await expect(page.getByLabel("Date")).toHaveValue("2026-11-25");
    await page.getByLabel("Platform").selectOption("facebook");
    await page.getByLabel("Format").selectOption("carousel");
    await page.getByLabel("Topic (for angle ranking)").fill("  HR  ");
    await page.getByLabel("Reach").fill("300");
    await page.getByRole("button", { name: "Save metrics" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Metrics logged." })).toBeVisible();
    expect(bodiesOf(calls, "POST /api/perf")).toEqual([
      { post_id: "2026-11-25-facebook", date: "2026-11-25", platform: "facebook", topic: "HR", format: "carousel", reach: 300 },
    ]);
    await page.getByRole("button", { name: "Hide metrics form" }).click();
    await expect(page.getByLabel("Reach")).toHaveCount(0);
  });

  test("metrics save failure shows the API error", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      "POST /api/perf": (route: Route) => route.fulfill({ status: 400, json: { error: "Reach must be a number." } }),
    };
    await setup(page, table);
    await perfTab(page).click();
    await page.getByRole("button", { name: "Log metrics" }).click();
    await page.getByRole("button", { name: "Save metrics" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Reach must be a number." })).toBeVisible();
  });

  test("saving a rating on the schedule refreshes perf when the panel is opened", async ({ page }) => {
    const table: ApiTable = {
      ...baseTable(fullWeek()),
      "PATCH /api/week": (_r: Route, body: unknown) => {
        const b = body as { date: string; channel: (typeof CHANNELS)[number] };
        return { ok: true, post: post(b.date, b.channel, { edit_rating: "as-is" }) };
      },
    };
    const calls = await setup(page, table);
    await tab(page, "Schedule (21)").click();
    await card(page, DATES[0], "linkedin").getByLabel("edit_rating").selectOption("5");
    await expect(card(page, DATES[0], "linkedin").getByRole("status")).toHaveText("Saved rating (5/5).");
    await perfTab(page).click();
    await expect.poll(() => calls.filter((c) => c.key === "GET /api/perf").length).toBeGreaterThan(0);
    await expect(page.getByText("0 / 20 posts logged")).toBeVisible();
  });
});

test.describe("week planner: local dates", () => {
  test.use({ timezoneId: "Asia/Kolkata" });

  test("manual metrics date is the local day, not the UTC day, just after midnight in India", async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-11-25T20:00:00Z"));
    await mockApi(page, baseTable(emptyWeek()));
    await page.goto("/week");
    await expect(page.getByRole("heading", { name: `Campaign brief (${WEEK})` })).toBeVisible();
    await tab(page, "Performance").click();
    await page.getByRole("button", { name: "Log metrics" }).click();
    await expect(page.getByLabel("Date")).toHaveValue("2026-11-26");
  });
});

test.describe("week planner: tabs and keyboard", () => {
  test("arrow keys, Home and End move selection and focus; only the active tab is tabbable", async ({ page }) => {
    await setup(page, baseTable(emptyWeek()));
    const tabs = page.getByRole("tablist", { name: "Week planner sections" }).getByRole("tab");
    await expect(tabs).toHaveText(["Brief", "Pillar", "Schedule (21)", "Performance"]);

    const expectActive = async (name: string, panelId: string) => {
      const t = tab(page, name);
      await expect(t).toHaveAttribute("aria-selected", "true");
      await expect(t).toHaveAttribute("tabindex", "0");
      await expect(t).toBeFocused();
      await expect(page.locator(`#${panelId}`)).toHaveAttribute("role", "tabpanel");
      await expect(page.getByRole("tab", { selected: false })).toHaveCount(3);
      for (const other of await page.getByRole("tab", { selected: false }).all()) {
        await expect(other).toHaveAttribute("tabindex", "-1");
      }
    };

    await tab(page, "Brief").focus();
    await page.keyboard.press("ArrowRight");
    await expectActive("Pillar", "panel-pillar");
    await page.keyboard.press("ArrowRight");
    await expectActive("Schedule (21)", "panel-schedule");
    await page.keyboard.press("ArrowRight");
    await expectActive("Performance", "panel-performance");
    await page.keyboard.press("ArrowRight");
    await expectActive("Brief", "panel-brief");
    await page.keyboard.press("ArrowLeft");
    await expectActive("Performance", "panel-performance");
    await page.keyboard.press("Home");
    await expectActive("Brief", "panel-brief");
    await page.keyboard.press("End");
    await expectActive("Performance", "panel-performance");
    await page.keyboard.press("ArrowUp");
    await expectActive("Performance", "panel-performance");

    await expect(page.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", "tab-performance");
  });

  test("Tab from the tablist moves into the panel, not to the next tab", async ({ page }) => {
    await setup(page, baseTable(emptyWeek()));
    await tab(page, "Brief").focus();
    await page.keyboard.press("Tab");
    await expect(tab(page, "Pillar")).not.toBeFocused();
    await expect(page.getByLabel("Campaign goal *")).toBeFocused();
  });
});
