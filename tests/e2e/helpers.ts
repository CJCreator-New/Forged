import type { Page, Route } from "@playwright/test";

export type Handler = (route: Route, body: unknown) => unknown | Promise<unknown>;
/** Key: "METHOD /api/path" (exact path, query ignored). Value: JSON to return, or a handler. */
export type ApiTable = Record<string, unknown | Handler>;

/**
 * Mocks every /api call. Unlisted calls fail the test loudly (status 599) so a refactor that adds or
 * renames a request is caught. Returns the list of calls made, for asserting request bodies.
 */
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
