import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const ENV_KEYS = [
  "OPENROUTER_API_KEY",
  "ANTHROPIC_API_KEY",
  "OPENAI_API_KEY",
  "TAVILY_API_KEY",
  "FIRECRAWL_API_KEY",
] as const;

let savedEnv: Record<string, string | undefined>;
let tmpDirs: string[] = [];

function makeRequest(headers: Record<string, string> = { host: "127.0.0.1:3000" }): Request {
  return new Request("http://127.0.0.1:3000/api/settings", { method: "GET", headers });
}

beforeEach(() => {
  savedEnv = {};
  for (const key of ENV_KEYS) {
    savedEnv[key] = process.env[key];
    delete process.env[key];
  }
  tmpDirs = [];
});

afterEach(() => {
  vi.restoreAllMocks();
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
  for (const dir of tmpDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("GET /api/settings", () => {
  it("returns 403 for non-local host and non-loopback forwarded headers", async () => {
    const cases: Record<string, string>[] = [
      { host: "evil.example.com" },
      { host: "192.168.1.10:3000" },
      {},
      { host: "127.0.0.1:3000", "x-forwarded-for": "203.0.113.5" },
      { host: "localhost:3000", "x-real-ip": "198.51.100.8" },
    ];
    for (const headers of cases) {
      const res = await GET(makeRequest(headers));
      expect(res.status).toBe(403);
    }
  });

  it("returns boolean-only keys for all 5 env vars and never leaks secret tokens", async () => {
    const resFalse = await GET(makeRequest());
    expect(resFalse.status).toBe(200);
    const jsonFalse = (await resFalse.json()) as {
      keys: Record<string, unknown>;
      models: Record<string, unknown>;
      searchCalls: { tavily: number; firecrawl: number; total: number };
    };
    expect(jsonFalse.keys).toEqual({
      openrouter: false,
      anthropic: false,
      openai: false,
      tavily: false,
      firecrawl: false,
    });

    const secrets = {
      OPENROUTER_API_KEY: "sk-or-secret-token-alpha-111",
      ANTHROPIC_API_KEY: "sk-ant-secret-token-beta-222",
      OPENAI_API_KEY: "sk-openai-secret-token-gamma-333",
      TAVILY_API_KEY: "tvly-secret-token-delta-444",
      FIRECRAWL_API_KEY: "fc-secret-token-epsilon-555",
    };
    for (const [k, v] of Object.entries(secrets)) {
      process.env[k] = v;
    }

    const resTrue = await GET(makeRequest({ host: "localhost:3000" }));
    expect(resTrue.status).toBe(200);
    const rawBody = await resTrue.text();
    for (const secret of Object.values(secrets)) {
      expect(rawBody).not.toContain(secret);
    }

    const jsonTrue = JSON.parse(rawBody) as { keys: Record<string, unknown> };
    expect(jsonTrue.keys).toEqual({
      openrouter: true,
      anthropic: true,
      openai: true,
      tavily: true,
      firecrawl: true,
    });
    for (const val of Object.values(jsonTrue.keys)) {
      expect(typeof val).toBe("boolean");
    }

    // Mixed subset with empty string treated as not set
    process.env.ANTHROPIC_API_KEY = "";
    delete process.env.OPENAI_API_KEY;
    delete process.env.FIRECRAWL_API_KEY;
    const resMixed = await GET(makeRequest());
    expect(resMixed.status).toBe(200);
    const jsonMixed = (await resMixed.json()) as { keys: Record<string, unknown> };
    expect(jsonMixed.keys).toEqual({
      openrouter: true,
      anthropic: false,
      openai: false,
      tavily: true,
      firecrawl: false,
    });
  });

  it("reads models dynamically from config/models.json and returns searchCalls slot", async () => {
    const expectedModels = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), "config", "models.json"), "utf8"),
    ) as { tasks: Record<string, { primary: string; fallback: string[] }> };

    const res = await GET(makeRequest());
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      models: Record<string, { primary: string; fallback: string[] }>;
      searchCalls: { tavily: number; firecrawl: number; total: number };
    };
    expect(json.models).toEqual(expectedModels.tasks);
    expect(json.searchCalls).toEqual({ tavily: 0, firecrawl: 0, total: 0 });
  });

  it("reflects updated config/models.json dynamically and handles missing or malformed files gracefully", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "postline-settings-"));
    tmpDirs.push(tmp);
    vi.spyOn(process, "cwd").mockReturnValue(tmp);

    // Missing config/models.json
    const missingRes = await GET(makeRequest());
    expect(missingRes.status).toBe(200);
    const missingJson = (await missingRes.json()) as { models: Record<string, unknown>; searchCalls: unknown };
    expect(missingJson.models).toEqual({});
    expect(missingJson.searchCalls).toEqual({ tavily: 0, firecrawl: 0, total: 0 });

    // Valid custom config/models.json
    fs.mkdirSync(path.join(tmp, "config"), { recursive: true });
    const customTasks = {
      ideas: { primary: "openrouter:test/model-a", fallback: ["openrouter:test/model-b"] },
      adapt: { primary: "openrouter:test/model-c", fallback: [] },
    };
    fs.writeFileSync(path.join(tmp, "config", "models.json"), JSON.stringify({ tasks: customTasks }), "utf8");

    const customRes = await GET(makeRequest());
    expect(customRes.status).toBe(200);
    const customJson = (await customRes.json()) as { models: Record<string, unknown> };
    expect(customJson.models).toEqual(customTasks);

    // Malformed config/models.json
    fs.writeFileSync(path.join(tmp, "config", "models.json"), "{not-valid-json", "utf8");
    const badRes = await GET(makeRequest());
    expect(badRes.status).toBe(200);
    const badJson = (await badRes.json()) as { models: Record<string, unknown> };
    expect(badJson.models).toEqual({});
  });
});
