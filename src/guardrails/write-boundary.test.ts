import { describe, expect, it } from "vitest";
import { isTest, listSource, read, rel } from "./scan";

const WRITE = /\b(?:fs|fsp|promises)\.(?:writeFile|appendFile|mkdir|rename|copyFile|cp|symlink)(?:Sync)?\(|createWriteStream\(|writeFileAtomic\(/;
const DELETE = /\b(?:fs|fsp|promises)\.(?:rm|rmdir|unlink)(?:Sync)?\(/;

const WRITERS = new Set([
  "src/app/api/features/route.ts",
  "src/app/api/logo/route.ts",
  "src/lib/pipeline/voice.ts",
  "src/lib/render/render.ts",
  "src/lib/store/atomic.ts",
  "src/lib/store/decks.ts",
  "src/lib/store/log.ts",
  "src/lib/store/markdown.ts",
  "src/lib/store/weeks.ts",
]);
const DELETERS = new Set([
  "src/app/api/logo/route.ts",
  "src/lib/pipeline/daily-actions.ts",
  "src/lib/store/atomic.ts",
  "src/lib/store/weeks.ts",
]);

const files = listSource().filter((f) => !isTest(f) && !rel(f).startsWith("src/guardrails/"));

describe("filesystem write boundary", () => {
  it.each(files.map((f) => [rel(f), f]))("%s", (name, file) => {
    const src = read(file);
    if (WRITE.test(src)) expect(WRITERS, `${name} writes files but is not an approved writer`).toContain(name);
    if (DELETE.test(src)) expect(DELETERS, `${name} deletes files but is not an approved deleter`).toContain(name);
  });

  it("has no stale allowlist entries", () => {
    const byName = new Map(files.map((f) => [rel(f), read(f)]));
    for (const name of WRITERS) expect(WRITE.test(byName.get(name) ?? ""), `${name} no longer writes`).toBe(true);
    for (const name of DELETERS) expect(DELETE.test(byName.get(name) ?? ""), `${name} no longer deletes`).toBe(true);
  });
});
