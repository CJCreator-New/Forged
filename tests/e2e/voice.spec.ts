import { expect, test, type Page, type Route } from "@playwright/test";
import { mockApi, type ApiTable } from "./helpers";
import { VOICE_PROFILE, baseTable } from "./mocks/daily";

const main = (page: Page) => page.getByRole("main");
const sample = (page: Page, n: number) => main(page).getByLabel(`Sample ${n}`, { exact: true });
const build = (page: Page) => main(page).getByRole("button", { name: "Build voice guide", exact: true });
const rebuild = (page: Page) => main(page).getByRole("button", { name: "Rebuild voice guide", exact: true });
const addSample = (page: Page) => main(page).getByRole("button", { name: "Add sample", exact: true });
const removeButtons = (page: Page) => main(page).getByRole("button", { name: /^Remove sample \d$/ });
const tab = (page: Page, name: "Guide" | "Rebuild") => main(page).getByRole("tab", { name, exact: true });
const loading = (page: Page) => main(page).getByRole("status", { name: "Loading voice guide" });
const toasts = (page: Page) => page.getByRole("status", { name: "Notifications" });
const voiceCalls = (calls: { key: string; body: unknown }[], key: string) => calls.filter((c) => c.key === key);

const fail = (status: number, json: unknown) => async (route: Route) => {
  await route.fulfill({ status, json });
};

async function open(page: Page, table: ApiTable = {}) {
  const calls = await mockApi(page, baseTable(table));
  await page.goto("/voice");
  return calls;
}

async function openRebuild(page: Page, table: ApiTable = {}) {
  const calls = await open(page, table);
  await tab(page, "Rebuild").click();
  await expect(main(page).getByRole("heading", { name: "Rebuild from samples" })).toBeVisible();
  return calls;
}

test.describe("voice", () => {
  test("shows the saved guide as readable text", async ({ page }) => {
    await open(page);
    const m = main(page);
    await expect(page).toHaveTitle(/Voice/);
    await expect(m.getByRole("heading", { level: 1, name: "Voice guide" })).toBeVisible();
    const guide = m.getByRole("region", { name: "Current guide" });
    await expect(guide.getByRole("heading", { name: "Current guide" })).toBeVisible();
    await expect(guide.getByText("In use")).toBeVisible();
    await expect(guide.getByText("content/voice.md")).toBeVisible();
    await expect(guide.getByRole("heading", { name: "Tone" })).toBeVisible();
    await expect(guide.getByRole("listitem").filter({ hasText: "Clear, direct, curious." })).toBeVisible();
    await expect(guide.getByText("## Tone")).toHaveCount(0);
    await expect(tab(page, "Guide")).toHaveAttribute("aria-selected", "true");
    await expect(m.getByRole("textbox")).toHaveCount(0);
  });

  test("loading state while the guide loads", async ({ page }) => {
    let release!: () => void;
    const opened = new Promise<void>((r) => (release = r));
    await open(page, {
      "GET /api/voice": async (route: Route) => {
        await opened;
        await route.fulfill({ json: { exists: true, content: VOICE_PROFILE } });
      },
    });
    await expect(loading(page)).toBeVisible();
    release();
    await expect(loading(page)).toHaveCount(0);
    await expect(main(page).getByText("Clear, direct, curious.")).toBeVisible();
  });

  test("sample controls are unavailable until the guide loads, then keep typed text", async ({ page }) => {
    let release!: () => void;
    const opened = new Promise<void>((r) => (release = r));
    await open(page, {
      "GET /api/voice": async (route: Route) => {
        await opened;
        await route.fulfill({ json: { exists: true, content: VOICE_PROFILE } });
      },
    });
    const m = main(page);
    await expect(loading(page)).toBeVisible();
    await expect(m.getByRole("textbox")).toHaveCount(0);
    await expect(m.getByRole("button")).toHaveCount(0);
    await expect(m.getByRole("tab")).toHaveCount(0);

    release();
    await expect(m.getByText("Clear, direct, curious.")).toBeVisible();
    await tab(page, "Rebuild").click();
    for (const n of [1, 2, 3]) await expect(sample(page, n)).toBeEnabled();
    await expect(addSample(page)).toBeEnabled();
    await expect(m.getByText("3 of 5 samples")).toBeVisible();

    for (const n of [1, 2, 3]) await sample(page, n).fill(`Typed ${n}`);
    await expect(rebuild(page)).toBeEnabled();
    await tab(page, "Guide").click();
    await expect(sample(page, 1)).toBeHidden();
    await tab(page, "Rebuild").click();
    for (const n of [1, 2, 3]) await expect(sample(page, n)).toHaveValue(`Typed ${n}`);
  });

  test("no guide yet explains the neutral voice and leads into the samples form", async ({ page }) => {
    await open(page, { "GET /api/voice": { exists: false } });
    const m = main(page);
    await expect(m.getByText("No voice guide yet", { exact: true })).toBeVisible();
    await expect(m.getByText("drafts use a neutral voice")).toBeVisible();
    await expect(m.getByRole("heading", { name: "Add your writing samples" })).toBeVisible();
    await expect(m.getByRole("tab")).toHaveCount(0);
    await expect(sample(page, 1)).toBeEnabled();
    await expect(build(page)).toBeDisabled();
    await expect(m.getByRole("button", { name: /voice guide$/ })).toHaveCount(1);
  });

  test("load error is shown", async ({ page }) => {
    await open(page, { "GET /api/voice": fail(500, { error: "Could not read content/voice.md." }) });
    const alert = main(page).getByRole("alert").first();
    await expect(alert).toContainText("Could not read content/voice.md.");
    await expect(alert.getByRole("button", { name: "Try again" })).toBeEnabled();
    await expect(main(page).getByRole("region", { name: "Current guide" })).toHaveCount(0);
  });

  test("load error can be retried and focus lands on the guide", async ({ page }) => {
    let healthy = false;
    const calls = await open(page, {
      "GET /api/voice": async (route: Route) => {
        if (!healthy) return route.fulfill({ status: 500, json: {} });
        await route.fulfill({ json: { exists: true, content: VOICE_PROFILE } });
      },
    });
    const m = main(page);
    await expect(m.getByRole("alert").first()).toContainText("Could not load the voice guide. Check that the app is running, then try again.");
    const before = voiceCalls(calls, "GET /api/voice").length;
    healthy = true;
    await m.getByRole("button", { name: "Try again" }).click();
    await expect(m.getByText("Clear, direct, curious.")).toBeVisible();
    await expect(m.getByRole("heading", { name: "Current guide" })).toBeFocused();
    await expect(m.getByRole("alert").filter({ hasText: "Could not" })).toHaveCount(0);
    expect(voiceCalls(calls, "GET /api/voice").length).toBeGreaterThan(before);
  });

  test("load error still lets you build a guide from samples", async ({ page }) => {
    const calls = await open(page, {
      "GET /api/voice": fail(500, { error: "Could not read content/voice.md." }),
      "POST /api/voice": { ok: true, path: "voice.md", content: "# Voice\n\nRecovered tone." },
    });
    const m = main(page);
    await expect(sample(page, 1)).toBeHidden();
    await m.getByText("Build a guide from samples anyway").click();
    await expect(m.getByText("If content/voice.md already holds a guide, building a new one replaces it.")).toBeVisible();
    for (const n of [1, 2, 3]) await sample(page, n).fill(`Sample text ${n}`);
    await build(page).click();
    await expect(m.getByText("Recovered tone.")).toBeVisible();
    await expect(m.getByRole("alert").filter({ hasText: "Could not" })).toHaveCount(0);
    expect(voiceCalls(calls, "POST /api/voice")).toHaveLength(1);
  });

  test("submit needs 3 to 5 non-empty samples; add and remove boxes", async ({ page }) => {
    await openRebuild(page);
    const m = main(page);
    await expect(rebuild(page)).toBeDisabled();
    await expect(m.getByText("Paste 3 to 5 posts or paragraphs you wrote yourself, up to 5,000 characters each.")).toBeVisible();
    await expect(m.getByText("Fill in every sample box to continue. 0 of 3 filled.")).toBeVisible();
    await expect(m.getByText("3 of 5 samples")).toBeVisible();
    await expect(removeButtons(page)).toHaveCount(0);

    await sample(page, 1).fill("One");
    await sample(page, 2).fill("   ");
    await sample(page, 3).fill("Three");
    await expect(rebuild(page)).toBeDisabled();
    await expect(m.getByText("Fill in every sample box to continue. 2 of 3 filled.")).toBeVisible();
    await sample(page, 2).fill("Two");
    await expect(rebuild(page)).toBeEnabled();
    await expect(m.getByText("3 samples ready.")).toBeVisible();
    await expect(m.getByText(/Fill in every sample box/)).toHaveCount(0);

    await addSample(page).click();
    await expect(sample(page, 4)).toBeFocused();
    await expect(m.getByText("4 of 5 samples")).toBeVisible();
    await expect(rebuild(page)).toBeDisabled();
    await expect(removeButtons(page)).toHaveCount(4);
    await addSample(page).click();
    await expect(sample(page, 5)).toBeVisible();
    await expect(m.getByText("5 of 5 samples")).toBeVisible();
    await expect(addSample(page)).toBeDisabled();

    await m.getByRole("button", { name: "Remove sample 5" }).click();
    await expect(addSample(page)).toBeFocused();
    await m.getByRole("button", { name: "Remove sample 4" }).click();
    await expect(sample(page, 4)).toHaveCount(0);
    await expect(removeButtons(page)).toHaveCount(0);
    await expect(rebuild(page)).toBeEnabled();

    await addSample(page).click();
    await sample(page, 4).fill("Four");
    await m.getByRole("button", { name: "Remove sample 2" }).click();
    await expect(sample(page, 1)).toHaveValue("One");
    await expect(sample(page, 2)).toHaveValue("Three");
    await expect(sample(page, 3)).toHaveValue("Four");
  });

  test("a sample over 5,000 characters is flagged and blocks the build", async ({ page }) => {
    const calls = await openRebuild(page);
    const m = main(page);
    await sample(page, 1).fill("One");
    await sample(page, 2).fill("x".repeat(5001));
    await sample(page, 3).fill("Three");
    await expect(m.getByText("5,001 of 5,000 characters")).toBeVisible();
    await expect(m.getByRole("alert").filter({ hasText: "Sample 2" })).toHaveText("Sample 2 is too long. Shorten it to 5,000 characters or fewer.");
    await expect(sample(page, 2)).toHaveAttribute("aria-invalid", "true");
    await expect(m.getByText("Shorten sample 2 to 5,000 characters or fewer.")).toBeVisible();
    await expect(rebuild(page)).toBeDisabled();

    await sample(page, 2).fill("x".repeat(5000));
    await expect(m.getByRole("alert").filter({ hasText: "Sample 2" })).toHaveCount(0);
    await expect(rebuild(page)).toBeEnabled();
    expect(voiceCalls(calls, "POST /api/voice")).toHaveLength(0);
  });

  test("rebuild sends trimmed samples, shows progress, then the new guide", async ({ page }) => {
    let release!: () => void;
    const opened = new Promise<void>((r) => (release = r));
    const calls = await openRebuild(page, {
      "POST /api/voice": async (route: Route) => {
        await opened;
        await route.fulfill({ json: { ok: true, path: "voice.md", content: "# Voice\n\nNew tone: warm." } });
      },
    });
    const m = main(page);
    await expect(m.getByText("Rebuilding replaces the guide saved in content/voice.md.")).toBeVisible();
    await sample(page, 1).fill("  First sample  ");
    await sample(page, 2).fill("Second sample");
    await sample(page, 3).fill("Third sample\n");
    await rebuild(page).click();
    await expect(m.getByRole("button", { name: "Building guide…" })).toBeDisabled();
    await expect(m.getByText("Building your guide from 3 samples. This can take a minute.")).toBeVisible();
    await expect(sample(page, 1)).toBeDisabled();
    await expect(addSample(page)).toBeDisabled();
    release();
    await expect(toasts(page).getByText("Saved voice guide to content/voice.md")).toBeVisible();
    await expect(tab(page, "Guide")).toHaveAttribute("aria-selected", "true");
    await expect(m.getByRole("heading", { name: "Current guide" })).toBeFocused();
    await expect(m.getByText("New tone: warm.")).toBeVisible();
    await expect(m.getByText("Clear, direct, curious.")).toHaveCount(0);
    expect(voiceCalls(calls, "POST /api/voice").map((c) => c.body)).toEqual([
      { samples: ["First sample", "Second sample", "Third sample"] },
    ]);
  });

  test("building replaces the no-guide empty state", async ({ page }) => {
    await open(page, {
      "GET /api/voice": { exists: false },
      "POST /api/voice": { ok: true, content: "# Voice\n\nFresh." },
    });
    for (const n of [1, 2, 3]) await sample(page, n).fill(`Sample text ${n}`);
    await build(page).click();
    await expect(main(page).getByText("Fresh.")).toBeVisible();
    await expect(main(page).getByText("No voice guide yet", { exact: true })).toHaveCount(0);
    await expect(main(page).getByText("drafts use a neutral voice")).toHaveCount(0);
    await expect(tab(page, "Guide")).toHaveAttribute("aria-selected", "true");
  });

  test("build errors are shown and the form stays usable", async ({ page }) => {
    await openRebuild(page, { "POST /api/voice": fail(400, { error: "Each sample needs at least 20 characters." }) });
    for (const n of [1, 2, 3]) await sample(page, n).fill(`Sample ${n}`);
    await rebuild(page).click();
    await expect(main(page).getByRole("alert").filter({ hasText: "Each sample" })).toHaveText("Each sample needs at least 20 characters.");
    await expect(rebuild(page)).toBeEnabled();
    await expect(sample(page, 1)).toHaveValue("Sample 1");
    await expect(tab(page, "Rebuild")).toHaveAttribute("aria-selected", "true");
    await expect(toasts(page).getByText(/Saved voice guide/)).toHaveCount(0);
    await expect(main(page).getByText("Clear, direct, curious.")).toBeHidden();
  });

  test("build 500 without a message uses the fallback", async ({ page }) => {
    await openRebuild(page, { "POST /api/voice": fail(500, {}) });
    for (const n of [1, 2, 3]) await sample(page, n).fill(`Sample ${n}`);
    await rebuild(page).click();
    await expect(main(page).getByRole("alert").filter({ hasText: "Could not" })).toHaveText(
      "Could not build the voice guide. Check your API key in Settings, then try again.",
    );
  });

  test("copy guide puts the saved markdown on the clipboard", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page);
    await main(page).getByRole("button", { name: "Copy guide" }).click();
    await expect(toasts(page).getByText("Copied voice guide")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(VOICE_PROFILE);
  });

  test("arrow keys move between the Guide and Rebuild views", async ({ page }) => {
    await open(page);
    await expect(main(page).getByText("Clear, direct, curious.")).toBeVisible();
    await tab(page, "Guide").focus();
    await page.keyboard.press("ArrowRight");
    await expect(tab(page, "Rebuild")).toBeFocused();
    await expect(tab(page, "Rebuild")).toHaveAttribute("aria-selected", "true");
    await expect(main(page).getByRole("tabpanel", { name: "Rebuild" })).toBeVisible();
    await expect(sample(page, 1)).toBeVisible();
    await page.keyboard.press("ArrowLeft");
    await expect(tab(page, "Guide")).toHaveAttribute("aria-selected", "true");
    await expect(main(page).getByRole("tabpanel", { name: "Guide" })).toBeVisible();
  });
});
