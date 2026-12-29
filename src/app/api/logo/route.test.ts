import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let tmp: string;
vi.mock("../../../lib/store/paths", () => ({
  resolveContentPath: (p: string) => path.join(tmp, p),
}));
vi.mock("../../../lib/features/flags", () => ({ logo: () => ({ enabled: true }) }));

import * as atomic from "../../../lib/store/atomic";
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
  it("POST rejects an oversized body sent without Content-Length", async () => {
    const form = new FormData();
    form.append("file", new File([svg], "a.svg"));
    form.append("padding", "x".repeat(3 * 1024 * 1024));
    const encoded = new Response(form);
    const bytes = new Uint8Array(await encoded.arrayBuffer());
    const stream = new ReadableStream({
      start(c) {
        for (let i = 0; i < bytes.length; i += 64 * 1024) c.enqueue(bytes.subarray(i, i + 64 * 1024));
        c.close();
      },
    });
    const req = new Request("http://127.0.0.1:3000/api/logo", {
      method: "POST",
      headers: { host: "127.0.0.1:3000", "content-type": encoded.headers.get("content-type") ?? "" },
      body: stream,
      duplex: "half",
    } as RequestInit);
    expect(req.headers.get("content-length")).toBeNull();
    const res = await POST(req);
    expect(res.status).toBe(413);
    expect(fs.existsSync(path.join(tmp, "assets", "logo.svg"))).toBe(false);
  });
  it("POST still saves a logo streamed without Content-Length", async () => {
    const encoded = new Response((() => {
      const f = new FormData();
      f.append("file", new File([svg], "a.svg"));
      return f;
    })());
    const req = new Request("http://127.0.0.1:3000/api/logo", {
      method: "POST",
      headers: { host: "127.0.0.1:3000", "content-type": encoded.headers.get("content-type") ?? "" },
      body: encoded.body,
      duplex: "half",
    } as RequestInit);
    expect((await POST(req)).status).toBe(200);
    expect(fs.existsSync(path.join(tmp, "assets", "logo.svg"))).toBe(true);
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
  it("POST keeps the old logo when writing the new logo fails", async () => {
    fs.mkdirSync(path.join(tmp, "assets"));
    fs.writeFileSync(path.join(tmp, "assets", "logo.png"), "old-png-bytes");
    const spy = vi.spyOn(atomic, "writeFileAtomic").mockRejectedValueOnce(new Error("disk full"));
    try {
      const res = await POST(upload("brand.svg", svg));
      expect(res.status).toBe(500);
      expect(fs.readFileSync(path.join(tmp, "assets", "logo.png"), "utf8")).toBe("old-png-bytes");
      expect(fs.existsSync(path.join(tmp, "assets", "logo.svg"))).toBe(false);
    } finally {
      spy.mockRestore();
    }
  });
  it("POST rejects an SVG with disallowed content past byte 1024", async () => {
    const evilSvg = `<svg xmlns="http://www.w3.org/2000/svg">${" ".repeat(2000)}<script>alert(1)</script></svg>`;
    const res = await POST(upload("brand.svg", evilSvg));
    expect(res.status).toBe(400);
    expect(fs.existsSync(path.join(tmp, "assets", "logo.svg"))).toBe(false);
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
