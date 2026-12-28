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
export const toPosix = (file: string) => file.replaceAll("\\", "/");
export const isRouteFile = (file: string) => !isTest(file) && /\/route\.tsx?$/.test(toPosix(file));
export const rel = (file: string) => path.relative(ROOT, file).split(path.sep).join("/");
export const read = (file: string) => fs.readFileSync(file, "utf8");
export function requireFiles<T>(files: readonly T[], label: string): readonly T[] {
  if (files.length === 0) throw new Error(`Expected at least one ${label}, found 0`);
  return files;
}

export interface ImportEdge {
  target: string;
  typeOnly: boolean;
}

function resolveSpec(file: string, spec: string): string | null {
  let base: string | null = null;
  if (spec.startsWith(".")) base = path.resolve(path.dirname(file), spec);
  else if (spec.startsWith("@/")) base = path.join(SRC, spec.slice(2));
  if (!base) return null;
  return (
    [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")].find(
      (p) => fs.existsSync(p) && fs.statSync(p).isFile(),
    ) ?? null
  );
}

const STATIC_IMPORT = /(?:^|\n)\s*(?:import|export)\s+(type\s+)?([^"'`;]*?)\s*from\s+["']([^"']+)["']|(?:^|\n)\s*import\s+["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g;

function onlyTypes(clause: string): boolean {
  const braces = clause.match(/^\{([\s\S]*)\}$/);
  if (!braces) return false;
  const names = braces[1].split(",").map((s) => s.trim()).filter(Boolean);
  return names.length > 0 && names.every((n) => /^type\s/.test(n));
}

export function importEdges(file: string): ImportEdge[] {
  const out = new Map<string, boolean>();
  for (const m of read(file).matchAll(STATIC_IMPORT)) {
    const spec = m[3] ?? m[4] ?? m[5];
    const typeOnly = m[3] !== undefined && (Boolean(m[1]) || onlyTypes(m[2].trim()));
    const target = resolveSpec(file, spec);
    if (target) out.set(target, (out.get(target) ?? true) && typeOnly);
  }
  return [...out].map(([target, typeOnly]) => ({ target, typeOnly }));
}

export function localImports(file: string): string[] {
  const src = read(file);
  const specs = new Set<string>();
  const re = /(?:^|\n)\s*(?:import|export)\s+(?!type\s)(?:[^"'`;]*?\sfrom\s+)?["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g;
  for (const m of src.matchAll(re)) specs.add(m[1] ?? m[2]);
  return [...specs].map((spec) => resolveSpec(file, spec)).filter((p): p is string => p !== null);
}
