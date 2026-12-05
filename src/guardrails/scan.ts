// Shared helpers for the guardrail tests: walk source files and resolve local imports.
import fs from "node:fs";
import path from "node:path";

export const ROOT = path.resolve(__dirname, "../..");
export const SRC = path.join(ROOT, "src");

export function listSource(dir = SRC): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listSource(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

export const isTest = (file: string) => /\.test\.tsx?$/.test(file);
export const rel = (file: string) => path.relative(ROOT, file).split(path.sep).join("/");
export const read = (file: string) => fs.readFileSync(file, "utf8");

/** Value imports only: `import type` and `export type` are erased at build time and cannot leak code. */
export function localImports(file: string): string[] {
  const src = read(file);
  const specs = new Set<string>();
  const re = /(?:^|\n)\s*(?:import|export)\s+(?!type\s)(?:[^"'`;]*?\sfrom\s+)?["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g;
  for (const m of src.matchAll(re)) specs.add(m[1] ?? m[2]);
  const resolved: string[] = [];
  for (const spec of specs) {
    let base: string | null = null;
    if (spec.startsWith(".")) base = path.resolve(path.dirname(file), spec);
    else if (spec.startsWith("@/")) base = path.join(SRC, spec.slice(2));
    if (!base) continue;
    const hit = [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")].find(
      (p) => fs.existsSync(p) && fs.statSync(p).isFile(),
    );
    if (hit) resolved.push(hit);
  }
  return resolved;
}
