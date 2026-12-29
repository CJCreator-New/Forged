import { promises as fs } from "node:fs";
import zlib from "node:zlib";
import { afterEach, describe, expect, it } from "vitest";
import { writeMarkdown } from "../../../../lib/store/markdown";
import { resolveContentPath } from "../../../../lib/store/paths";
import * as handlers from "./route";

const { POST } = handlers;

const WEEK = "2099-W49";
const DATE = "2099-12-01";
const LOCAL = { host: "127.0.0.1:3000" };

function listAndReadZip(buf: Buffer): Record<string, string> {
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= 0; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) throw new Error("Missing EOCD");
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  const total = buf.readUInt16LE(eocdOffset + 10);
  const out: Record<string, string> = {};
  let ptr = cdOffset;
  for (let i = 0; i < total; i++) {
    const method = buf.readUInt16LE(ptr + 10);
    const compSize = buf.readUInt32LE(ptr + 20);
    const nameLen = buf.readUInt16LE(ptr + 28);
    const extraLen = buf.readUInt16LE(ptr + 30);
    const commentLen = buf.readUInt16LE(ptr + 32);
    const lfhOffset = buf.readUInt32LE(ptr + 42);
    const name = buf.subarray(ptr + 46, ptr + 46 + nameLen).toString("utf8");
    const lfhNameLen = buf.readUInt16LE(lfhOffset + 26);
    const lfhExtraLen = buf.readUInt16LE(lfhOffset + 28);
    const dataStart = lfhOffset + 30 + lfhNameLen + lfhExtraLen;
    const raw = buf.subarray(dataStart, dataStart + compSize);
    out[name] = (method === 0 ? raw : zlib.inflateRawSync(raw)).toString("utf8");
    ptr += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

afterEach(async () => {
  await fs.rm(resolveContentPath(`weeks/${WEEK}`), { recursive: true, force: true });
});

describe("POST /api/export/[week]", () => {
  it("has no GET handler, because exporting marks posts exported", () => {
    expect("GET" in handlers).toBe(false);
  });

  it("rejects non-local requests with 403", async () => {
    const res = await POST(new Request(`http://evil.com/api/export/${WEEK}`, { method: "POST", headers: { host: "evil.com" } }), {
      params: Promise.resolve({ week: WEEK }),
    });
    expect(res.status).toBe(403);
  });

  it("returns 400 on invalid week and 404 when week does not exist", async () => {
    const bad = await POST(new Request("http://127.0.0.1:3000/api/export/bad-week", { method: "POST", headers: LOCAL }), {
      params: Promise.resolve({ week: "bad-week" }),
    });
    expect(bad.status).toBe(400);

    const missing = await POST(new Request(`http://127.0.0.1:3000/api/export/${WEEK}`, { method: "POST", headers: LOCAL }), {
      params: Promise.resolve({ week: WEEK }),
    });
    expect(missing.status).toBe(404);
  });

  it("returns a valid ZIP stream/buffer containing README.md and exportable posts", async () => {
    await writeMarkdown(`weeks/${WEEK}/days/${DATE}/linkedin.md`, {
      data: { id: `${DATE}-linkedin`, platform: "linkedin", status: "draft", review_required: false },
      body: "\nClean week post for ZIP export.\n",
    });
    await writeMarkdown(`weeks/${WEEK}/days/${DATE}/instagram.md`, {
      data: { id: `${DATE}-instagram`, platform: "instagram", status: "draft", review_required: true },
      body: "\nUnreviewed post.\n",
    });
    for (const name of ["brief", "pillar"]) {
      await writeMarkdown(`weeks/${WEEK}/${name}.backup-2099-11-30T10-00-00-000Z.md`, { data: {}, body: "\nOld copy.\n" });
    }

    const res = await POST(new Request(`http://127.0.0.1:3000/api/export/${WEEK}`, { method: "POST", headers: LOCAL }), {
      params: Promise.resolve({ week: WEEK }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/zip");
    expect(res.headers.get("content-disposition")).toBe(`attachment; filename="${WEEK}.zip"`);

    const buf = Buffer.from(await res.arrayBuffer());
    const entries = listAndReadZip(buf);
    expect(Object.keys(entries).sort()).toEqual(["README.md", `days/${DATE}/linkedin.md`]);
    expect(entries["README.md"]).toContain(`# Postline Week Export: ${WEEK}`);
    expect(entries["README.md"]).toContain(`${DATE} (instagram)`);
    expect(entries[`days/${DATE}/linkedin.md`]).toContain("status: exported");
    expect(entries[`days/${DATE}/instagram.md`]).toBeUndefined();
  });

  it("returns 422 when strict=true and a post is blocked", async () => {
    await writeMarkdown(`weeks/${WEEK}/days/${DATE}/linkedin.md`, {
      data: { id: `${DATE}-linkedin`, platform: "linkedin", status: "draft", review_required: false },
      body: "\nBlocked emoji 🚀.\n",
    });

    const res = await POST(new Request(`http://127.0.0.1:3000/api/export/${WEEK}?strict=true`, { method: "POST", headers: LOCAL }),
      { params: Promise.resolve({ week: WEEK }) },
    );
    expect(res.status).toBe(422);
  });
});
