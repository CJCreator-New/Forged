import { describe, expect, it } from "vitest";
import { isTest, listSource, localImports, read, rel } from "./scan";

const FORBIDDEN_DIRS = ["src/lib/gateway/", "src/lib/trends/", "src/lib/store/"];
const SECRET_ENV = /process\.env(?:\.(?!NODE_ENV\b|NEXT_PUBLIC_)\w+|\[)/;

function chainTo(start: string): string[] | null {
  const seen = new Map<string, string | null>([[start, null]]);
  const queue = [start];
  while (queue.length) {
    const file = queue.shift()!;
    const r = rel(file);
    if (file !== start && (FORBIDDEN_DIRS.some((d) => r.startsWith(d)) || SECRET_ENV.test(read(file)))) {
      const chain = [r];
      for (let p = seen.get(file); p; p = seen.get(p)) chain.unshift(rel(p));
      return chain;
    }
    for (const dep of localImports(file)) {
      if (!seen.has(dep)) {
        seen.set(dep, file);
        queue.push(dep);
      }
    }
  }
  return null;
}

const clientFiles = listSource().filter((f) => !isTest(f) && /^\s*["']use client["']/.test(read(f)));

describe("client/server boundary", () => {
  it("finds the client components", () => {
    expect(clientFiles.length).toBeGreaterThan(0);
  });
  it.each(clientFiles.map((f) => [rel(f), f]))("%s never reaches server-only code", (_name, file) => {
    const chain = chainTo(file);
    expect(
      chain,
      `Client code reaches server-only code via ${chain?.join(" -> ")}. Break the first value import in that chain: move what the client needs into a pure module (src/lib/schemas or src/lib/client), fetch it through apiJson, or use \`import type\` (ADR 0001 rule 2, ADR 0003).`,
    ).toBeNull();
  });
});
