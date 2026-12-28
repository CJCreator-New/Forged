import path from "node:path";
import { describe, expect, it } from "vitest";
import { importEdges, isRouteFile, listSource, read, rel, requireFiles, SRC } from "./scan";

const HANDLER_FILE = path.join(SRC, "lib/http/handler.ts");
const METHODS = /^export\s+(?:async\s+)?(?:function|const|let|var)\s+(GET|POST|PUT|PATCH|DELETE)\b(.*)/gm;
const WRAPPED = /^\s*=\s*route\(/;
const ALLOWLIST = new Set<string>([]);

const rawHandlers = (src: string) => [...src.matchAll(METHODS)].filter((m) => !WRAPPED.test(m[2])).map((m) => m[1]);
const routes = listSource(path.join(SRC, "app/api")).filter(isRouteFile);

describe("route wrapper (ADR 0009 rule 2)", () => {
  it("finds API route files to check", () => {
    expect(requireFiles(routes, "API route file under src/app/api/").length).toBeGreaterThan(0);
  });

  it.each(routes.map((f) => [rel(f), f]))("%s builds every handler with route()", (name, file) => {
    const src = read(file);
    const raw = rawHandlers(src);
    const fix = `${name}: write each handler as \`export const GET = route({ body?, query?, error? }, (ctx) => ...)\`, with route imported from src/lib/http/handler.ts. It runs the local guard, validation, observability and error mapping, so delete any hand-written copies (ADR 0009 rule 2)`;
    if (ALLOWLIST.has(name)) return;
    expect(raw, fix).toEqual([]);
    if (src.match(METHODS)) {
      expect(importEdges(file).some((e) => e.target === HANDLER_FILE && !e.typeOnly), fix).toBe(true);
    }
  });

  it("allowlist has no stale entries", () => {
    const byName = new Map(routes.map((f) => [rel(f), read(f)]));
    const stale = [...ALLOWLIST].filter((name) => rawHandlers(byName.get(name) ?? "").length === 0);
    expect(stale, "These routes now use route(): delete them from ALLOWLIST in src/guardrails/route-wrapper.test.ts").toEqual([]);
  });
});
