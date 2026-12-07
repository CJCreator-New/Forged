import { describe, expect, it } from "vitest";
import { config, proxy } from "./proxy";

const call = (path: string, headers: Record<string, string>) => proxy(new Request(`http://127.0.0.1:3000${path}`, { headers }));
const matcher = new RegExp(`^${config.matcher[0]}$`);

describe("page proxy (ADR 0010)", () => {
  it("lets local page requests through", () => {
    expect(call("/settings", { host: "127.0.0.1:3000" })).toBeUndefined();
    expect(call("/daily", { host: "localhost:3000", "sec-fetch-site": "same-origin" })).toBeUndefined();
    expect(call("/daily", { host: "127.0.0.1:3000", "sec-fetch-site": "none" })).toBeUndefined();
  });

  it("refuses a rebinding host, a remote forwarder and a cross-site browser request", async () => {
    for (const headers of <Record<string, string>[]>[
      { host: "evil.example:3000" },
      { host: "127.0.0.1:3000", "x-forwarded-for": "1.2.3.4" },
      { host: "127.0.0.1:3000", "sec-fetch-site": "cross-site" },
      { host: "127.0.0.1:3000", origin: "https://evil.example" },
    ]) {
      const res = call("/settings", headers);
      expect(res?.status).toBe(403);
      expect(await res?.json()).toEqual({ error: "This app only answers requests from this computer." });
    }
  });

  it("covers every page but leaves API routes to route() and static assets alone", () => {
    for (const path of ["/", "/daily", "/settings", "/carousel", "/voice", "/week"]) expect(matcher.test(path), path).toBe(true);
    for (const path of ["/api/features", "/_next/static/chunks/a.js", "/_next/image/x", "/favicon.ico"]) {
      expect(matcher.test(path), path).toBe(false);
    }
  });
});
