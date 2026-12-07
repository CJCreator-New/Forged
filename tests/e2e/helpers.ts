import type { Page, Route } from "@playwright/test";

export type Handler = (route: Route, body: unknown) => unknown | Promise<unknown>;
export type ApiTable = Record<string, unknown | Handler>;

export async function mockApi(page: Page, table: ApiTable) {
  const calls: { key: string; body: unknown }[] = [];
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const key = `${req.method()} ${url.pathname}`;
    let body: unknown = null;
    try {
      body = req.postDataJSON();
    } catch {
      body = req.postData();
    }
    calls.push({ key, body });
    if (!(key in table)) return route.fulfill({ status: 599, json: { error: `unmocked ${key}` } });
    const entry = table[key];
    if (typeof entry === "function") {
      const out = await (entry as Handler)(route, body);
      if (out !== undefined) return route.fulfill({ json: out });
      return;
    }
    return route.fulfill({ json: entry });
  });
  return calls;
}

export async function holdHydration(page: Page) {
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  await page.route((url) => url.pathname.startsWith("/_next/static/chunks/") && url.pathname.endsWith(".js"), async (route) => {
    await held;
    await route.continue();
  });
  return release;
}
