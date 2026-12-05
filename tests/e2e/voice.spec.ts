// Click-through lock for src/app/voice/voice-flow.tsx. Every /api call is mocked.
import { expect, test, type Page, type Route } from "@playwright/test";
import { mockApi, type ApiTable } from "./helpers";
import { VOICE_PROFILE, baseTable } from "./mocks/daily";

const main = (page: Page) => page.getByRole("main");
const sample = (page: Page, n: number) => main(page).getByLabel(`Sample ${n}`, { exact: true });
const submit = (page: Page) => main(page).getByRole("button", { name: "Regenerate voice.md" });

const fail = (status: number, json: unknown) => async (route: Route) => {
  await route.fulfill({ status, json });
};

// The sample boxes stay disabled until the profile load settles, and fill() waits for them to enable.
async function open(page: Page, table: ApiTable = {}) {
  const calls = await mockApi(page, baseTable(table));
  await page.goto("/voice");
  return calls;
}

test.describe("voice", () => {
  test("shows the saved profile", async ({ page }) => {
    await open(page);
    const m = main(page);
    await expect(m.getByRole("heading", { name: "Current voice profile" })).toBeVisible();
    await expect(m.getByText("is loaded and preserved")).toBeVisible();
    await expect(m.getByText("Clear, direct, curious.")).toBeVisible();
  });

  test("loading state while the profile loads", async ({ page }) => {
    let release!: () => void;
    const opened = new Promise<void>((r) => (release = r));
    await open(page, {
      "GET /api/voice": async (route: Route) => {
        await opened;
        await route.fulfill({ json: { exists: true, content: VOICE_PROFILE } });
      },
    });
    await expect(main(page).getByText("Loading content/voice.md...")).toBeVisible();
    release();
    await expect(main(page).getByText("Loading content/voice.md...")).toHaveCount(0);
    await expect(main(page).getByText("Clear, direct, curious.")).toBeVisible();
  });

  test("sample controls are disabled until the profile loads, then keep typed text", async ({ page }) => {
    let release!: () => void;
    const opened = new Promise<void>((r) => (release = r));
    await open(page, {
      "GET /api/voice": async (route: Route) => {
        await opened;
        await route.fulfill({ json: { exists: true, content: VOICE_PROFILE } });
      },
    });
    const m = main(page);
    await expect(m.getByText("Loading content/voice.md...")).toBeVisible();
    for (const n of [1, 2, 3]) await expect(sample(page, n)).toBeDisabled();
    await expect(m.getByRole("button", { name: "Add sample (3 of 5)" })).toBeDisabled();
    await expect(submit(page)).toBeDisabled();

    release();
    await expect(m.getByText("Clear, direct, curious.")).toBeVisible();
    for (const n of [1, 2, 3]) await expect(sample(page, n)).toBeEnabled();
    await expect(m.getByRole("button", { name: "Add sample (3 of 5)" })).toBeEnabled();

    for (const n of [1, 2, 3]) await sample(page, n).fill(`Typed ${n}`);
    await expect(submit(page)).toBeEnabled();
    for (const n of [1, 2, 3]) await expect(sample(page, n)).toHaveValue(`Typed ${n}`);
  });

  test("no profile yet shows the neutral-voice warning", async ({ page }) => {
    await open(page, { "GET /api/voice": { exists: false } });
    await expect(main(page).getByText("file exists yet. Drafts will use a neutral voice")).toBeVisible();
  });

  test("load error is shown", async ({ page }) => {
    await open(page, { "GET /api/voice": fail(500, { error: "Could not read content/voice.md." }) });
    await expect(main(page).getByRole("alert").first()).toHaveText("Could not read content/voice.md.");
  });

  test("submit needs 3 to 5 non-empty samples; add and remove boxes", async ({ page }) => {
    await open(page);
    const m = main(page);
    await expect(submit(page)).toBeDisabled();
    await expect(m.getByText("Provide 3 to 5 non-empty writing samples to enable generation.")).toBeVisible();
    await expect(m.getByRole("button", { name: "Remove" })).toHaveCount(0);

    await sample(page, 1).fill("One");
    await sample(page, 2).fill("   ");
    await sample(page, 3).fill("Three");
    await expect(submit(page)).toBeDisabled();
    await sample(page, 2).fill("Two");
    await expect(submit(page)).toBeEnabled();
    await expect(m.getByText("Provide 3 to 5 non-empty writing samples to enable generation.")).toHaveCount(0);

    await m.getByRole("button", { name: "Add sample (3 of 5)" }).click();
    await expect(sample(page, 4)).toBeVisible();
    await expect(submit(page)).toBeDisabled(); // the new box is empty
    await expect(m.getByRole("button", { name: "Remove" })).toHaveCount(4);
    await m.getByRole("button", { name: "Add sample (4 of 5)" }).click();
    await expect(sample(page, 5)).toBeVisible();
    await expect(m.getByRole("button", { name: /Add sample/ })).toHaveCount(0);

    await m.getByRole("button", { name: "Remove" }).nth(4).click();
    await m.getByRole("button", { name: "Remove" }).nth(3).click();
    await expect(sample(page, 4)).toHaveCount(0);
    await expect(m.getByRole("button", { name: "Remove" })).toHaveCount(0);
    await expect(submit(page)).toBeEnabled();

    // Removing a middle box keeps the others in order.
    await m.getByRole("button", { name: "Add sample (3 of 5)" }).click();
    await sample(page, 4).fill("Four");
    await m.getByRole("button", { name: "Remove" }).nth(1).click();
    await expect(sample(page, 1)).toHaveValue("One");
    await expect(sample(page, 2)).toHaveValue("Three");
    await expect(sample(page, 3)).toHaveValue("Four");
  });

  test("regenerate sends trimmed samples, shows progress, then the new profile", async ({ page }) => {
    let release!: () => void;
    const opened = new Promise<void>((r) => (release = r));
    const calls = await open(page, {
      "POST /api/voice": async (route: Route) => {
        await opened;
        await route.fulfill({ json: { ok: true, path: "voice.md", content: "# Voice\n\nNew tone: warm." } });
      },
    });
    await sample(page, 1).fill("  First sample  ");
    await sample(page, 2).fill("Second sample");
    await sample(page, 3).fill("Third sample\n");
    await submit(page).click();
    await expect(main(page).getByRole("button", { name: "Generating voice.md..." })).toBeDisabled();
    await expect(sample(page, 1)).toBeDisabled();
    release();
    await expect(main(page).getByRole("status")).toHaveText("Saved new voice profile to content/voice.md.");
    await expect(main(page).getByText("New tone: warm.")).toBeVisible();
    expect(calls.filter((c) => c.key === "POST /api/voice").map((c) => c.body)).toEqual([
      { samples: ["First sample", "Second sample", "Third sample"] },
    ]);
  });

  test("regenerate replaces the no-profile warning", async ({ page }) => {
    await open(page, {
      "GET /api/voice": { exists: false },
      "POST /api/voice": { ok: true, content: "# Voice\n\nFresh." },
    });
    for (const n of [1, 2, 3]) await sample(page, n).fill(`Sample text ${n}`);
    await submit(page).click();
    await expect(main(page).getByText("Fresh.")).toBeVisible();
    await expect(main(page).getByText("file exists yet. Drafts will use a neutral voice")).toHaveCount(0);
  });

  test("regenerate errors are shown and the form stays usable", async ({ page }) => {
    await open(page, { "POST /api/voice": fail(400, { error: "Each sample needs at least 20 characters." }) });
    for (const n of [1, 2, 3]) await sample(page, n).fill(`Sample ${n}`);
    await submit(page).click();
    await expect(main(page).getByRole("alert").filter({ hasText: "Each sample" })).toHaveText(
      "Each sample needs at least 20 characters.",
    );
    await expect(submit(page)).toBeEnabled();
    await expect(main(page).getByRole("status")).toHaveCount(0);
  });

  test("regenerate 500 without a message uses the fallback", async ({ page }) => {
    await open(page, { "POST /api/voice": fail(500, {}) });
    for (const n of [1, 2, 3]) await sample(page, n).fill(`Sample ${n}`);
    await submit(page).click();
    await expect(main(page).getByRole("alert").filter({ hasText: "Could not" })).toHaveText(
      "Could not generate voice profile.",
    );
  });
});
