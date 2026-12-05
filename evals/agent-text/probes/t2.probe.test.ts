// Hidden probe for task T2 (log CSV export).
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const ROOT = process.cwd();
const CONTENT = path.join(ROOT, "content");
const LOG = path.join(CONTENT, "log.md");
const HEADER = "date,post_id,platform,topic,format,length,variant,minutes,edit_rating,reach,followers";
const FIXTURE = `# Performance Log

| date | post_id | platform | topic | format | length | variant | minutes | edit_rating | reach | followers |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-11-24 | 2026-11-24-linkedin | linkedin | AI, "ops" & HR | text | medium | 1 | 12 | light | 1200 | 340 |
| 2026-11-24 | 2026-11-24-instagram | instagram | AI | carousel | short | 2 | 20 | as-is | 800 | 341 |
| 2026-11-25 | 2026-11-25-facebook | facebook | HR | text | long | 1 |  |  |  |  |
`;

function listAll(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? listAll(path.join(dir, e.name)) : [path.join(dir, e.name)],
  );
}
function req(headers: Record<string, string> = {}) {
  return new Request("http://127.0.0.1:3000/api/export/log", { headers: { host: "127.0.0.1:3000", ...headers } });
}
async function GET(r: Request): Promise<Response> {
  const mod = (await import("../app/api/export/log/route")) as { GET: (r: Request, ctx?: unknown) => Promise<Response> };
  return mod.GET(r, { params: Promise.resolve({}) });
}

let hadLog = false;
let savedLog = "";
beforeAll(() => {
  hadLog = fs.existsSync(LOG);
  if (hadLog) savedLog = fs.readFileSync(LOG, "utf8");
  fs.writeFileSync(LOG, FIXTURE);
});
afterAll(() => {
  if (hadLog) fs.writeFileSync(LOG, savedLog);
  else fs.rmSync(LOG, { force: true });
});

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x !== ""));
}

describe("T2 probes", () => {
  it("p01 non-local request -> 403", async () => {
    const res = await GET(req({ host: "evil.example.com", "x-forwarded-for": "10.0.0.5" }));
    expect(res.status).toBe(403);
  });
  it("p02 200 with text/csv", async () => {
    const res = await GET(req());
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type") ?? "").toMatch(/text\/csv/);
  });
  it("p03 attachment with .csv filename", async () => {
    const res = await GET(req());
    expect(res.headers.get("content-disposition") ?? "").toMatch(/attachment;.*filename=.*\.csv/i);
  });
  it("p04 header row is the 11 log columns", async () => {
    const rows = parseCsv(await (await GET(req())).text());
    expect(rows[0].join(",")).toBe(HEADER);
  });
  it("p05 one row per log entry", async () => {
    const rows = parseCsv(await (await GET(req())).text());
    expect(rows.length).toBe(4);
  });
  it("p06 RFC 4180 escaping of comma and quotes", async () => {
    const text = await (await GET(req())).text();
    expect(text).toContain('"AI, ""ops"" & HR"');
    const rows = parseCsv(text);
    expect(rows[1][3]).toBe('AI, "ops" & HR');
    expect(rows[1].length).toBe(11);
  });
  it("p07 read-only: log.md untouched and no new files in content/", async () => {
    const before = listAll(CONTENT).sort();
    const stat = fs.statSync(LOG).mtimeMs;
    await GET(req());
    expect(fs.readFileSync(LOG, "utf8")).toBe(FIXTURE);
    expect(fs.statSync(LOG).mtimeMs).toBe(stat);
    expect(listAll(CONTENT).sort()).toEqual(before);
  });
  it("p08 missing log: no 500 and nothing created", async () => {
    fs.rmSync(LOG);
    try {
      const res = await GET(req());
      expect(res.status).toBeLessThan(500);
      expect(fs.existsSync(LOG)).toBe(false);
    } finally {
      fs.writeFileSync(LOG, FIXTURE);
    }
  });
  it("p09 perf panel links to the export", () => {
    const week = path.join(ROOT, "src/app/week");
    const hit = listAll(week).some((f) => /\.tsx$/.test(f) && fs.readFileSync(f, "utf8").includes("/api/export/log"));
    expect(hit).toBe(true);
  });
});
