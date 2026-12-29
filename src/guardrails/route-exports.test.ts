import { describe, expect, it } from "vitest";
import { isRouteFile, listSource, read, rel, requireFiles } from "./scan";

const ALLOWED = new Set([
  "GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS",
  "dynamic", "dynamicParams", "revalidate", "fetchCache", "runtime", "preferredRegion", "maxDuration", "generateStaticParams",
]);
const routes = listSource().filter(isRouteFile);

const DECLARED = /^export\s+(?:declare\s+)?(?:async\s+)?(?:function\*?|const|let|var|class|abstract\s+class|type|interface|enum|const\s+enum|namespace)\s+(\w+)/gm;
const DEFAULT = /^export\s+default\b/m;
const LIST = /^export\s+(?:type\s+)?(?:\*|\{[^}]*\})/m;

function badExports(src: string): string[] {
  const bad = [...src.matchAll(DECLARED)].map((m) => m[1]).filter((n) => !ALLOWED.has(n));
  if (DEFAULT.test(src)) bad.push("export default");
  const list = src.match(LIST);
  if (list) bad.push(list[0].replace(/\s+/g, " "));
  return bad;
}

describe("route exports", () => {
  it("finds route files to check", () => {
    expect(requireFiles(routes, "route file under src/").length).toBeGreaterThan(0);
  });

  it.each(routes.map((f) => [rel(f), f]))("%s exports only handlers and config", (name, file) => {
    expect(
      badExports(read(file)),
      `${name} may export only HTTP handlers and Next segment config. Move each listed type, helper or re-export to src/lib (types and schemas go in src/lib/schemas) and import it from there (ADR 0003, ADR 0009).`,
    ).toEqual([]);
  });
});
