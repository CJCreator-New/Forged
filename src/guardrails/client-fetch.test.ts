// UI code calls the API through src/lib/client/api (apiJson / apiRaw), never raw fetch.
// Every screen was moved off fetch, so nothing is allowlisted; keep it that way.
import { describe, expect, it } from "vitest";
import { isTest, listSource, read, rel } from "./scan";

const FETCH = /\bfetch\(/;
const ALLOWLIST = new Set<string>([]);
// A body read that throws inside useAction's run() is swallowed, so the click silently does nothing.
// Twice in the screen refactor: catch every .blob()/.json() read on a raw Response.
const UNCAUGHT_BODY_READ = /\.res\.(?:blob|json|text)\(\)(?!\.catch\()/;

const uiFiles = listSource().filter((f) => {
  const r = rel(f);
  return !isTest(f) && r.endsWith(".tsx") && ((r.startsWith("src/app/") && !r.startsWith("src/app/api/")) || r.startsWith("src/components/"));
});

describe("client fetch", () => {
  it.each(uiFiles.map((f) => [rel(f), f]))("%s", (name, file) => {
    if (FETCH.test(read(file))) {
      expect(ALLOWLIST, `${name}: Use apiJson/apiRaw from src/lib/client/api`).toContain(name);
    }
  });
  it.each(uiFiles.map((f) => [rel(f), f]))("%s catches raw body reads", (name, file) => {
    const hit = read(file).match(UNCAUGHT_BODY_READ);
    expect(hit?.[0], `${name}: add .catch(() => null) and show an error`).toBeUndefined();
  });
  it("allowlist has no stale entries", () => {
    const byName = new Map(uiFiles.map((f) => [rel(f), read(f)]));
    for (const name of ALLOWLIST) {
      expect(FETCH.test(byName.get(name) ?? ""), `${name} no longer uses fetch: remove it from the allowlist`).toBe(true);
    }
  });
});
