import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const mockListSwitches = vi.fn(() => [{ key: "icons", defaultValue: false, currentValue: false }]);

vi.mock("../../../lib/features/switches", () => ({
  listSwitches: () => mockListSwitches(),
}));

import { GET, PATCH } from "./route";

let tmp: string;
const original = {
  trend_mode: false,
  humanise: true,
  carousel_render: false,
  icons: false,
  theme: "clean-light",
  styling: { corner: "rounded", card: "flat", padding: "medium" },
  logo: { enabled: false, corner: "top-right", size: "small", opacity: 1, all_slides: false },
  variants: 2,
  length: "medium",
  performance_loop: { enabled: true, min_posts: 20, min_group: 3 },
  linter_soft_warnings: true,
};
const defaultsFile = () => path.join(tmp, "config", "features.json");
const localFile = () => path.join(tmp, "config", "features.local.json");
const readDefaults = () => JSON.parse(fs.readFileSync(defaultsFile(), "utf8"));
const readLocal = () => JSON.parse(fs.readFileSync(localFile(), "utf8"));

const req = (body: unknown, headers: Record<string, string> = { host: "127.0.0.1:3000" }) =>
  new Request("http://127.0.0.1:3000/api/features", {
    method: "PATCH",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

beforeEach(() => {
  mockListSwitches.mockReset();
  mockListSwitches.mockReturnValue([{ key: "icons", defaultValue: false, currentValue: false }]);
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "postline-feat-"));
  fs.mkdirSync(path.join(tmp, "config"));
  fs.writeFileSync(defaultsFile(), JSON.stringify(original));
  vi.spyOn(process, "cwd").mockReturnValue(tmp);
});
afterEach(() => {
  vi.restoreAllMocks();
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe("/api/features", () => {
  it("GET lists switches and rejects non-local", async () => {
    expect((await GET(new Request("http://x/api/features", { headers: { host: "127.0.0.1:3000" } }))).status).toBe(200);
    expect((await GET(new Request("http://x/api/features", { headers: { host: "evil.com" } }))).status).toBe(403);
  });

  it("GET returns 422 with clear error when settings file is invalid", async () => {
    mockListSwitches.mockImplementationOnce(() => {
      throw new Error("Invalid config/features.local.json: Unexpected token");
    });
    const res = await GET(new Request("http://x/api/features", { headers: { host: "127.0.0.1:3000" } }));
    expect(res.status).toBe(422);
    const body = (await res.json()) as { error: string };
    expect(body.error).toMatch(/Invalid config\/features\.local\.json/);
  });

  it("PATCH rejects non-local", async () => {
    expect((await PATCH(req({ icons: true }, { host: "evil.com" }))).status).toBe(403);
    expect(readDefaults()).toEqual(original);
    expect(fs.existsSync(localFile())).toBe(false);
  });

  it("PATCH rejects unknown keys and empty objects", async () => {
    const bodies = [{}, { bogus: 1 }, { icons: true, bogus: 1 }, { logo: {} }, { styling: {} }, { performance_loop: {} }];
    for (const body of bodies) {
      expect((await PATCH(req(body))).status).toBe(400);
    }
    expect(readDefaults()).toEqual(original);
    expect(fs.existsSync(localFile())).toBe(false);
  });

  it("PATCH rejects wrong types and out-of-range values", async () => {
    const bodies = [
      { trend_mode: "yes" },
      { humanise: 1 },
      { carousel_render: 1 },
      { icons: "yes" },
      { linter_soft_warnings: "no" },
      { theme: "neon" },
      { styling: { corner: "pointy" } },
      { styling: { color: "red" } },
      { logo: { enabled: "x" } },
      { logo: { corner: "center" } },
      { logo: { size: "huge" } },
      { logo: { opacity: 0.5 } },
      { logo: { opacity: 1.1 } },
      { logo: { opacity: null } },
      { logo: { opacity: "0.8" } },
      { logo: { all_slides: "true" } },
      { logo: { unknown: true } },
      { variants: 0 },
      { variants: 4 },
      { variants: 2.5 },
      { variants: "2" },
      { length: "standard" },
      { length: "extra-long" },
      { performance_loop: { enabled: "yes" } },
      { performance_loop: { min_posts: 0 } },
      { performance_loop: { min_group: 1.5 } },
      { performance_loop: { extra: 1 } },
    ];
    for (const body of bodies) {
      expect((await PATCH(req(body))).status).toBe(400);
    }
    expect(readDefaults()).toEqual(original);
    expect(fs.existsSync(localFile())).toBe(false);
  });

  it("PATCH writes all 11 switches and all 5 logo sub-fields to config/features.local.json and leaves defaults untouched", async () => {
    const res = await PATCH(
      req({
        trend_mode: true,
        humanise: false,
        carousel_render: true,
        icons: true,
        theme: "dark-tech",
        styling: { corner: "square", card: "shadow", padding: "large" },
        logo: { enabled: true, corner: "bottom-left", size: "large", opacity: 0.85, all_slides: true },
        variants: 3,
        length: "long",
        performance_loop: { enabled: false, min_posts: 25, min_group: 4 },
        linter_soft_warnings: false,
      }),
    );
    expect(res.status).toBe(200);
    expect(readDefaults()).toEqual(original);
    expect(readLocal()).toEqual({
      trend_mode: true,
      humanise: false,
      carousel_render: true,
      icons: true,
      theme: "dark-tech",
      styling: { corner: "square", card: "shadow", padding: "large" },
      logo: { enabled: true, corner: "bottom-left", size: "large", opacity: 0.85, all_slides: true },
      variants: 3,
      length: "long",
      performance_loop: { enabled: false, min_posts: 25, min_group: 4 },
      linter_soft_warnings: false,
    });
    expect(fs.readFileSync(localFile(), "utf8")).toContain('\n  "theme"');
  });

  it("PATCH merges partial nested objects and accepts variants=1 (off)", async () => {
    const res = await PATCH(
      req({
        variants: 1,
        logo: { size: "medium", opacity: 0.6 },
        styling: { corner: "very-rounded" },
        performance_loop: { min_posts: 10 },
      }),
    );
    expect(res.status).toBe(200);
    expect(readDefaults()).toEqual(original);
    const after = readLocal();
    expect(after.variants).toBe(1);
    expect(after.logo).toEqual({ enabled: false, corner: "top-right", size: "medium", opacity: 0.6, all_slides: false });
    expect(after.styling).toEqual({ corner: "very-rounded", card: "flat", padding: "medium" });
    expect(after.performance_loop).toEqual({ enabled: true, min_posts: 10, min_group: 3 });
    expect(after.trend_mode).toBe(false);
  });

  it("PATCH copies existing non-default choices from config/features.json into local file once without modifying defaults", async () => {
    const existingChoices = { ...original, icons: true, variants: 3 };
    fs.writeFileSync(defaultsFile(), JSON.stringify(existingChoices));

    const first = await PATCH(req({ trend_mode: true }));
    expect(first.status).toBe(200);
    expect(readDefaults()).toEqual(existingChoices);
    expect(readLocal().icons).toBe(true);
    expect(readLocal().variants).toBe(3);
    expect(readLocal().trend_mode).toBe(true);

    const second = await PATCH(req({ icons: false }));
    expect(second.status).toBe(200);
    expect(readDefaults()).toEqual(existingChoices);
    expect(readLocal().icons).toBe(false);
    expect(readLocal().variants).toBe(3);
    expect(readLocal().trend_mode).toBe(true);
  });

  it("PATCH returns 422 with clear error when config/features.local.json is invalid JSON or fails schema", async () => {
    fs.writeFileSync(localFile(), "{broken", "utf8");
    const badJsonRes = await PATCH(req({ trend_mode: true }));
    expect(badJsonRes.status).toBe(422);
    expect(((await badJsonRes.json()) as { error: string }).error).toMatch(/Invalid config\/features\.local\.json/);

    fs.writeFileSync(localFile(), JSON.stringify({ variants: 99 }), "utf8");
    const badSchemaRes = await PATCH(req({ trend_mode: true }));
    expect(badSchemaRes.status).toBe(422);
    expect(((await badSchemaRes.json()) as { error: string }).error).toMatch(/Invalid config\/features\.local\.json/);
  });
});
