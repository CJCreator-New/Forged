import { expect, test } from "@playwright/test";

const PAGES = ["/", "/daily", "/settings", "/carousel", "/voice", "/week"];
const REFUSED = { error: "This app only answers requests from this computer." };

test.describe("local guard on pages (ADR 0010)", () => {
  for (const path of PAGES) {
    test(`${path} answers 127.0.0.1 and refuses a rebinding host or a cross-site request`, async ({ request }) => {
      expect((await request.get(path)).status()).toBe(200);
      for (const headers of <Record<string, string>[]>[{ host: "evil.example" }, { "sec-fetch-site": "cross-site" }, { origin: "https://evil.example" }]) {
        const res = await request.get(path, { headers });
        expect(res.status(), JSON.stringify(headers)).toBe(403);
        expect(await res.json()).toEqual(REFUSED);
      }
    });
  }

  test("a refused page does not leak the server-rendered flags", async ({ request }) => {
    expect(await (await request.get("/settings")).text()).toContain("trend_mode");
    const res = await request.get("/settings", { headers: { host: "evil.example" } });
    expect(res.status()).toBe(403);
    expect(await res.text()).not.toContain("trend_mode");
  });
});
