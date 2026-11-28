import { promises as fs } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { resolveContentPath } from "../../../../lib/store/paths";
import { GET, POST } from "./route";

const DATE = "2099-10-15";
const LOCAL = { host: "127.0.0.1:3000" };

afterEach(async () => {
  await fs.rm(resolveContentPath(`daily/${DATE}`), { recursive: true, force: true });
});

describe("/api/export/deck", () => {
  it("rejects non-local requests with 403", async () => {
    const res = await GET(
      new Request(`http://evil.com/api/export/deck?date=${DATE}&channel=linkedin`, {
        headers: { host: "evil.com" },
      }),
    );
    expect(res.status).toBe(403);
  });

  it("returns 400 on bad params and 404 when no deck exists", async () => {
    const bad = await POST(
      new Request("http://127.0.0.1:3000/api/export/deck", {
        method: "POST",
        headers: LOCAL,
        body: JSON.stringify({ date: DATE, channel: "bad" }),
      }),
    );
    expect(bad.status).toBe(400);

    const missing = await GET(
      new Request(`http://127.0.0.1:3000/api/export/deck?date=${DATE}&channel=linkedin`, {
        headers: LOCAL,
      }),
    );
    expect(missing.status).toBe(404);
  });

  it("returns JSON metadata and supports format=zip", async () => {
    const rendersDir = `daily/${DATE}/renders/linkedin`;
    await fs.mkdir(resolveContentPath(rendersDir), { recursive: true });
    await fs.writeFile(resolveContentPath(`${rendersDir}/slide-01.png`), Buffer.from("png1"));
    await fs.writeFile(resolveContentPath(`${rendersDir}/deck.pdf`), Buffer.from("pdf1"));
    await fs.writeFile(resolveContentPath(`${rendersDir}/alt.txt`), "Slide 1: Cover.", "utf8");

    const jsonRes = await POST(
      new Request("http://127.0.0.1:3000/api/export/deck", {
        method: "POST",
        headers: LOCAL,
        body: JSON.stringify({ date: DATE, channel: "linkedin" }),
      }),
    );
    expect(jsonRes.status).toBe(200);
    const json = await jsonRes.json();
    expect(json.pngs).toEqual([`${rendersDir}/slide-01.png`]);
    expect(json.pdf).toBe(`${rendersDir}/deck.pdf`);
    expect(json.altText).toBe("Slide 1: Cover.");

    const zipRes = await GET(
      new Request(`http://127.0.0.1:3000/api/export/deck?date=${DATE}&channel=linkedin&format=zip`, {
        headers: LOCAL,
      }),
    );
    expect(zipRes.status).toBe(200);
    expect(zipRes.headers.get("content-type")).toBe("application/zip");
    const buf = Buffer.from(await zipRes.arrayBuffer());
    expect(buf.subarray(0, 2).toString("utf8")).toBe("PK");
  });
});
