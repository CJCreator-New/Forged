import { afterEach, describe, expect, it, vi } from "vitest";
import { logStructured, redactSecrets } from "./observability";

describe("log redaction", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("never prints a secret env value, wherever it appears in the fields", () => {
    vi.stubEnv("OPENROUTER_API_KEY", "sk-or-v1-supersecretvalue");
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    logStructured("gateway.call", { error: "401 for key sk-or-v1-supersecretvalue", nested: { k: "sk-or-v1-supersecretvalue" } });
    const line = String(spy.mock.calls[0][0]);
    expect(line).not.toContain("supersecretvalue");
    expect(line).toContain("[redacted]");
  });

  it("leaves ordinary text alone", () => {
    expect(redactSecrets("model=openrouter:x status=ok")).toBe("model=openrouter:x status=ok");
  });
});
