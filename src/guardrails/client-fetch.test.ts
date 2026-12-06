import { describe, expect, it } from "vitest";
import { isTest, listSource, read, rel } from "./scan";

const FETCH = /\bfetch\(/;
const ALLOWLIST = new Set<string>([]);
const UNCAUGHT_BODY_READ = /\.res\.(?:blob|json|text)\(\)(?!\.catch\()/;

const uiFiles = listSource().filter((f) => {
  const r = rel(f);
  if (isTest(f)) return false;
  if (r.startsWith("src/lib/client/")) return r !== "src/lib/client/api.ts";
  return r.endsWith(".tsx") && ((r.startsWith("src/app/") && !r.startsWith("src/app/api/")) || r.startsWith("src/components/"));
});

describe("client fetch", () => {
  it.each(uiFiles.map((f) => [rel(f), f]))("%s", (name, file) => {
    if (FETCH.test(read(file))) {
      expect(ALLOWLIST, `${name} calls fetch() directly: call apiJson (JSON) or apiRaw (blobs, streams) from src/lib/client/api.ts instead, and never add files to ALLOWLIST (ADR 0003 rule 1)`).toContain(name);
    }
  });
  it.each(uiFiles.map((f) => [rel(f), f]))("%s catches raw body reads", (name, file) => {
    const hit = read(file).match(UNCAUGHT_BODY_READ);
    expect(hit?.[0], `${name} reads a raw response body without a catch: append .catch(() => null) to ${hit?.[0]} and show an error banner when it is null (ADR 0003)`).toBeUndefined();
  });
  it("allowlist has no stale entries", () => {
    const byName = new Map(uiFiles.map((f) => [rel(f), read(f)]));
    for (const name of ALLOWLIST) {
      expect(FETCH.test(byName.get(name) ?? ""), `${name} no longer uses fetch: delete it from ALLOWLIST in src/guardrails/client-fetch.test.ts`).toBe(true);
    }
  });
});
