// UI code calls the API through src/lib/client/api (apiJson / apiRaw), never raw fetch.
// The allowlist is the files that still use fetch before the Phase 3 refactor. It can only shrink:
// an entry that no longer uses fetch fails until it is removed.
import { describe, expect, it } from "vitest";
import { isTest, listSource, read, rel } from "./scan";

const FETCH = /\bfetch\(/;
const ALLOWLIST = new Set([
  "src/app/carousel/carousel-flow.tsx",
  "src/app/daily/daily-flow.tsx",
  "src/app/daily/result-card.tsx",
  "src/app/page.tsx",
  "src/app/settings/settings-flow.tsx",
  "src/app/voice/voice-flow.tsx",
  "src/app/week/perf-panel.tsx",
  "src/app/week/post-card.tsx",
  "src/app/week/week-flow.tsx",
  "src/components/nav.tsx",
]);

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
  it("allowlist has no stale entries", () => {
    const byName = new Map(uiFiles.map((f) => [rel(f), read(f)]));
    for (const name of ALLOWLIST) {
      expect(FETCH.test(byName.get(name) ?? ""), `${name} no longer uses fetch: remove it from the allowlist`).toBe(true);
    }
  });
});
