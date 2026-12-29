import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import * as configMod from "../config";
import { UpstreamError } from "../http/errors";
import { callJson, callModel, gatewayStatus } from "./index";

vi.mock("../config", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../config")>();
  return { ...actual };
});

const SECRET = "test-key-123";

function ok(content: string): Response {
  return new Response(
    JSON.stringify({
      choices: [{ message: { content } }],
      usage: { prompt_tokens: 3, completion_tokens: 4, total_tokens: 7 },
    }),
    { status: 200 },
  );
}

function status(code: number): Response {
  return new Response("upstream body", { status: code });
}

let fetchMock: ReturnType<typeof vi.fn>;
let logs: ReturnType<typeof vi.spyOn>[];

beforeEach(() => {
  process.env.OPENROUTER_API_KEY = SECRET;
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  logs = [
    vi.spyOn(console, "log").mockImplementation(() => {}),
    vi.spyOn(console, "error").mockImplementation(() => {}),
    vi.spyOn(console, "warn").mockImplementation(() => {}),
  ];
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.OPENROUTER_API_KEY;
});

function allLogged(): string {
  return logs.map((s) => JSON.stringify(s.mock.calls)).join("");
}

describe("callModel", () => {
  it("falls back on 429 and records attempts", async () => {
    fetchMock.mockResolvedValueOnce(status(429)).mockResolvedValueOnce(ok("hello"));
    const res = await callModel("ideas", { user: "hi" });
    expect(res.text).toBe("hello");
    expect(res.attempts).toHaveLength(2);
    expect(res.model).toBe(res.attempts[1]);
    expect(res.usage.totalTokens).toBe(7);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("moves past a 5xx and succeeds", async () => {
    fetchMock.mockResolvedValueOnce(status(503)).mockResolvedValueOnce(ok("fine"));
    const res = await callModel("pillar", { system: "s", user: "u" });
    expect(res.text).toBe("fine");
    expect(res.attempts).toHaveLength(2);
  });

  it("falls back on HTTP 408 and succeeds with the next model", async () => {
    fetchMock.mockResolvedValueOnce(status(408)).mockResolvedValueOnce(ok("recovered"));
    const res = await callModel("ideas", { user: "hi" });
    expect(res.text).toBe("recovered");
    expect(res.attempts).toHaveLength(2);
    expect(res.model).toBe(res.attempts[1]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("falls back when a chat-completions reply is truncated (finish_reason: length)", async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: "partial" }, finish_reason: "length" }],
            usage: { prompt_tokens: 3, completion_tokens: 100, total_tokens: 103 },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(ok("complete"));
    const res = await callModel("ideas", { user: "hi" });
    expect(res.text).toBe("complete");
    expect(res.attempts).toHaveLength(2);
    expect(res.model).toBe(res.attempts[1]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("falls back when an Anthropic reply is truncated (stop_reason: max_tokens)", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-ant-test-trunc";
    vi.spyOn(configMod, "loadTaskConfig").mockReturnValueOnce({
      primary: "anthropic:claude-3-5-sonnet-latest",
      fallback: ["openrouter:or/model"],
    });
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            content: [{ type: "text", text: "cut off" }],
            stop_reason: "max_tokens",
            usage: { input_tokens: 10, output_tokens: 4096 },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(ok("from fallback"));
    try {
      const res = await callModel("ideas", { user: "hi" });
      expect(res.text).toBe("from fallback");
      expect(res.attempts).toEqual(["claude-3-5-sonnet-latest", "or/model"]);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    } finally {
      delete process.env.ANTHROPIC_API_KEY;
    }
  });

  it("throws naming the variable when the key is missing, without any key value", async () => {
    delete process.env.OPENROUTER_API_KEY;
    await expect(callModel("ideas", { user: "hi" })).rejects.toThrow("OPENROUTER_API_KEY");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("never leaks the key into console output or error messages", async () => {
    fetchMock.mockResolvedValueOnce(status(500)).mockResolvedValueOnce(ok("fine"));
    await callModel("ideas", { user: "hi" });
    fetchMock.mockImplementation(async () => status(500));
    let message = "";
    try {
      await callModel("ideas", { user: "hi" });
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).not.toContain(SECRET);
    expect(allLogged()).not.toContain(SECRET);
    expect(allLogged()).not.toContain("hi\"");
  });

  it("reports key presence as booleans only", () => {
    const s = gatewayStatus();
    expect(s.openrouter).toBe(true);
    expect(JSON.stringify(s)).not.toContain(SECRET);
  });

  it("falls back from OpenRouter 429 to Anthropic adapter", async () => {
    const antSecret = "sk-ant-test-secret-999";
    process.env.ANTHROPIC_API_KEY = antSecret;
    vi.spyOn(configMod, "loadTaskConfig").mockReturnValueOnce({
      primary: "openrouter:or/model",
      fallback: ["anthropic:claude-3-5-sonnet-latest"],
    });

    fetchMock
      .mockResolvedValueOnce(status(429))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            content: [{ type: "text", text: "from anthropic" }],
            usage: { input_tokens: 10, output_tokens: 5 },
          }),
          { status: 200 },
        ),
      );

    const res = await callModel("ideas", { system: "sys", user: "hi" });
    delete process.env.ANTHROPIC_API_KEY;

    expect(res).toEqual({
      text: "from anthropic",
      model: "claude-3-5-sonnet-latest",
      usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 },
      attempts: ["or/model", "claude-3-5-sonnet-latest"],
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [url, init] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(url).toBe("https://api.anthropic.com/v1/messages");
    expect((init.headers as Record<string, string>)["x-api-key"]).toBe(antSecret);
    expect(allLogged()).not.toContain(antSecret);
  });

  it("falls back from OpenRouter 503 to OpenAI adapter", async () => {
    const oaiSecret = "sk-openai-test-secret-888";
    process.env.OPENAI_API_KEY = oaiSecret;
    vi.spyOn(configMod, "loadTaskConfig").mockReturnValueOnce({
      primary: "openrouter:or/model",
      fallback: ["openai:gpt-4o-mini"],
    });

    fetchMock.mockResolvedValueOnce(status(503)).mockResolvedValueOnce(ok("from openai"));

    const res = await callModel("ideas", { user: "hi" });
    delete process.env.OPENAI_API_KEY;

    expect(res).toEqual({
      text: "from openai",
      model: "gpt-4o-mini",
      usage: { promptTokens: 3, completionTokens: 4, totalTokens: 7 },
      attempts: ["or/model", "gpt-4o-mini"],
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [url, init] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(url).toBe("https://api.openai.com/v1/chat/completions");
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${oaiSecret}`);
    expect(allLogged()).not.toContain(oaiSecret);
  });

  it("throws naming ANTHROPIC_API_KEY or OPENAI_API_KEY when key is missing", async () => {
    delete process.env.ANTHROPIC_API_KEY;
    vi.spyOn(configMod, "loadTaskConfig").mockReturnValueOnce({
      primary: "anthropic:claude-3-5-sonnet-latest",
      fallback: [],
    });
    await expect(callModel("ideas", { user: "hi" })).rejects.toThrow("ANTHROPIC_API_KEY");

    delete process.env.OPENAI_API_KEY;
    vi.spyOn(configMod, "loadTaskConfig").mockReturnValueOnce({
      primary: "openai:gpt-4o-mini",
      fallback: [],
    });
    await expect(callModel("ideas", { user: "hi" })).rejects.toThrow("OPENAI_API_KEY");
  });
});

describe("callModel failure handling", () => {
  it("times out when the response body stalls after the headers", async () => {
    fetchMock.mockImplementation(async (_url: string, init: RequestInit) => {
      const signal = init.signal as AbortSignal;
      const body = new ReadableStream({
        start(controller) {
          signal.addEventListener("abort", () => controller.error(new Error("aborted")));
        },
      });
      return new Response(body, { status: 200 });
    });
    vi.spyOn(configMod, "loadTaskConfig").mockReturnValueOnce({ primary: "openrouter:or/model", fallback: [] });
    await expect(callModel("ideas", { user: "hi" }, { timeoutMs: 20 })).rejects.toBeInstanceOf(UpstreamError);
  }, 2000);

  it("reports a provider 4xx as an upstream failure, not a bug", async () => {
    fetchMock.mockResolvedValueOnce(status(401));
    await expect(callModel("ideas", { user: "hi" })).rejects.toBeInstanceOf(UpstreamError);
  });

  it("rejects immediately with AbortError without calling fetch when signal is already aborted", async () => {
    vi.spyOn(configMod, "loadTaskConfig").mockReturnValueOnce({
      primary: "openrouter:or/model",
      fallback: ["openrouter:other/model"],
    });
    const ac = new AbortController();
    ac.abort();
    await expect(callModel("ideas", { user: "hi" }, { signal: ac.signal })).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not fall back to the next model when the caller signal aborts mid-request", async () => {
    vi.spyOn(configMod, "loadTaskConfig").mockReturnValueOnce({
      primary: "openrouter:or/model",
      fallback: ["openrouter:other/model"],
    });
    const ac = new AbortController();
    fetchMock.mockImplementationOnce(async (_url: string, init: RequestInit) => {
      const sig = init.signal as AbortSignal;
      return new Promise<Response>((_resolve, reject) => {
        sig.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")), { once: true });
        ac.abort();
      });
    });
    await expect(callModel("ideas", { user: "hi" }, { signal: ac.signal })).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("propagates AbortError from callJson without retrying", async () => {
    vi.spyOn(configMod, "loadTaskConfig").mockReturnValueOnce({
      primary: "openrouter:or/model",
      fallback: ["openrouter:other/model"],
    });
    const ac = new AbortController();
    fetchMock.mockImplementationOnce(async (_url: string, init: RequestInit) => {
      const sig = init.signal as AbortSignal;
      return new Promise<Response>((_resolve, reject) => {
        sig.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")), { once: true });
        ac.abort();
      });
    });
    await expect(callJson("ideas", { user: "hi" }, z.object({ n: z.number() }), { signal: ac.signal })).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("callModel model fallback", () => {
  it("skips a model whose key is missing and records the reason", async () => {
    delete process.env.ANTHROPIC_API_KEY;
    vi.spyOn(configMod, "loadTaskConfig").mockReturnValueOnce({
      primary: "anthropic:claude-x",
      fallback: ["openrouter:or/model"],
    });
    fetchMock.mockResolvedValueOnce(ok("from openrouter"));
    const res = await callModel("ideas", { user: "hi" });
    expect(res.text).toBe("from openrouter");
    expect(res.model).toBe("or/model");
    expect(res.attempts).toEqual(["claude-x (skipped: ANTHROPIC_API_KEY not set)", "or/model"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("skips a model the provider answers 404 for and records the reason", async () => {
    vi.spyOn(configMod, "loadTaskConfig").mockReturnValueOnce({
      primary: "openrouter:gone/model",
      fallback: ["openrouter:or/model"],
    });
    fetchMock.mockResolvedValueOnce(status(404)).mockResolvedValueOnce(ok("fine"));
    const res = await callModel("ideas", { user: "hi" });
    expect(res.text).toBe("fine");
    expect(res.attempts).toEqual(["gone/model (skipped: HTTP 404)", "or/model"]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([401, 403])("stops with UpstreamError on %i when the key is set", async (code) => {
    vi.spyOn(configMod, "loadTaskConfig").mockReturnValueOnce({
      primary: "openrouter:or/model",
      fallback: ["openrouter:other/model"],
    });
    fetchMock.mockResolvedValueOnce(status(code)).mockResolvedValueOnce(ok("never"));
    await expect(callModel("ideas", { user: "hi" })).rejects.toBeInstanceOf(UpstreamError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("names every missing key, never a value, when all models are skipped", async () => {
    delete process.env.OPENROUTER_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    process.env.OPENAI_API_KEY = "sk-openai-present-777";
    vi.spyOn(configMod, "loadTaskConfig").mockReturnValueOnce({
      primary: "openrouter:or/model",
      fallback: ["anthropic:claude-x", "openai:gone-model"],
    });
    fetchMock.mockResolvedValueOnce(status(404));
    let err: unknown;
    try {
      await callModel("ideas", { user: "hi" });
    } catch (e) {
      err = e;
    }
    delete process.env.OPENAI_API_KEY;
    expect(err).toBeInstanceOf(UpstreamError);
    const message = (err as Error).message;
    expect(message).toContain("OPENROUTER_API_KEY");
    expect(message).toContain("ANTHROPIC_API_KEY");
    expect(message).not.toContain("OPENAI_API_KEY");
    expect(message).not.toContain("sk-openai-present-777");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("callJson", () => {
  const schema = z.object({ n: z.number() });

  it("retries once on bad JSON then succeeds, stripping code fences", async () => {
    fetchMock.mockResolvedValueOnce(ok("not json")).mockResolvedValueOnce(ok("```json\n{\"n\": 5}\n```"));
    const out = await callJson("ideas", { user: "u" }, schema);
    expect(out.data).toEqual({ n: 5 });
    expect(out.attempts).toHaveLength(2);
    expect(out.model).toBe(out.attempts[1]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("throws after two bad outputs without echoing the raw output", async () => {
    fetchMock.mockImplementation(async () => ok("RAW-MODEL-OUTPUT"));
    let message = "";
    try {
      await callJson("ideas", { user: "u" }, schema);
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toContain("JSON validation failed");
    expect(message).not.toContain("RAW-MODEL-OUTPUT");
    expect(allLogged()).not.toContain("RAW-MODEL-OUTPUT");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("retries on schema mismatch then throws the zod message", async () => {
    fetchMock.mockImplementation(async () => ok("{\"n\": \"x\"}"));
    await expect(callJson("ideas", { user: "u" }, schema)).rejects.toThrow(/number/);
  });
});
