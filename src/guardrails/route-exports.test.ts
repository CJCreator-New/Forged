import { describe, expect, it } from "vitest";
import { isTest, listSource, read, rel } from "./scan";

const ALLOWED = new Set([
  "GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS",
  "dynamic", "dynamicParams", "revalidate", "fetchCache", "runtime", "preferredRegion", "maxDuration", "generateStaticParams",
]);
const routes = listSource().filter((f) => !isTest(f) && /\/route\.tsx?$/.test(f));

describe("route exports", () => {
  it.each(routes.map((f) => [rel(f), f]))("%s exports only handlers and config", (_n, file) => {
    const names = [...read(file).matchAll(/^export\s+(?:async\s+)?(?:function|const|let|class)\s+(\w+)/gm)].map((m) => m[1]);
    expect(names.filter((n) => !ALLOWED.has(n))).toEqual([]);
  });
});
