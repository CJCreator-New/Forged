import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let tmp: string;
vi.mock("../../../lib/store/paths", () => ({
  resolveContentPath: (p: string) => path.join(tmp, p),
}));
vi.mock("../../../lib/features/flags", () => ({ logo: () => ({ enabled: true }) }));

import { GET, POST } from "./route";

const svg = '<svg xmlns="http://www.w3.org/2000/svg"></svg>';

function upload(name: string, data: BlobPart, headers: Record<string, string> = { host: "127.0.0.1:3000" }) {
  const form = new FormData();
  form.append("file", new File([data], name));
  return new Request("http://127.0.0.1:3000/api/logo", { method: "POST", headers, body: form });
}

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "postline-logo-"));
});
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

describe("/api/logo", () => {
  it("POST rejects non-local requests", async () => {
    expect((await POST(upload("a.svg", svg, { host: "evil.com" }))).status).toBe(403);
    expect(fs.existsSync(path.join(tmp, "assets"))).toBe(false);
  });
  it("POST rejects over 2 MB by Content-Length before reading the body", async () => {
    const req = new Request("http://127.0.0.1:3000/api/logo", {
      method: "POST",
      headers: { host: "127.0.0.1:3000", "content-length": String(3 * 1024 * 1024) },
      body: "x",
    });
    const formData = vi.spyOn(req, "formData");
    const res = await POST(req);
    expect(res.status).toBe(413);
    expect(formData).not.toHaveBeenCalled();
  });
  it("POST rejects a file over 2 MB", async () => {
    const res = await POST(upload("a.svg", svg + " ".repeat(2 * 1024 * 1024)));
    expect(res.status).toBe(413);
    expect(fs.existsSync(path.join(tmp, "assets", "logo.svg"))).toBe(false);
  });
  it("POST rejects wrong types", async () => {
    expect((await POST(upload("a.gif", "GIF89a"))).status).toBe(400);
  });
  it("POST saves an svg and replaces a png", async () => {
    fs.mkdirSync(path.join(tmp, "assets"));
    fs.writeFileSync(path.join(tmp, "assets", "logo.png"), "old");
    const res = await POST(upload("brand.svg", svg));
    expect(res.status).toBe(200);
    expect((await res.json()).ok).toBe(true);
    expect(fs.readdirSync(path.join(tmp, "assets"))).toEqual(["logo.svg"]);
  });
  it("GET reports presence", async () => {
    const get = () => GET(new Request("http://127.0.0.1:3000/api/logo", { headers: { host: "127.0.0.1:3000" } }));
    expect(await (await get()).json()).toEqual({ present: false, kind: null, enabled: true });
    fs.mkdirSync(path.join(tmp, "assets"));
    fs.writeFileSync(path.join(tmp, "assets", "logo.svg"), svg);
    expect(await (await get()).json()).toEqual({ present: true, kind: "svg", enabled: true });
    expect((await GET(new Request("http://x/api/logo", { headers: { host: "evil.com" } }))).status).toBe(403);
  });
});
