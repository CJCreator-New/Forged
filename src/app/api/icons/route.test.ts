import { describe, expect, it } from "vitest";
import { GET } from "./route";

const req = (qs: string, host = "127.0.0.1:3000") =>
  new Request(`http://127.0.0.1:3000/api/icons${qs}`, { headers: { host } });

describe("GET /api/icons", () => {
  it("rejects non-local requests", async () => {
    expect((await GET(req("?q=a", "evil.com"))).status).toBe(403);
  });
  it("returns names", async () => {
    const json = await (await GET(req("?q=arrow"))).json();
    expect(Array.isArray(json.names)).toBe(true);
    expect(json.names.length).toBeGreaterThan(0);
  });
});
