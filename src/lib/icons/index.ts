import fs from "node:fs";
import path from "node:path";

const ICON_DIR = path.join(process.cwd(), "node_modules", "lucide-static", "icons");
const MAX_LIMIT = 200;

let names: string[] | null = null;
let nameSet: Set<string> | null = null;

function load(): string[] {
  if (!names) {
    names = fs
      .readdirSync(ICON_DIR)
      .filter((f) => f.endsWith(".svg"))
      .map((f) => f.slice(0, -4))
      .sort();
    nameSet = new Set(names);
  }
  return names;
}

export function listIconNames(): string[] {
  return load().slice();
}

export function isKnownIcon(name: string): boolean {
  load();
  return typeof name === "string" && nameSet!.has(name);
}

export function searchIcons(query: string, limit = 40): string[] {
  const all = load();
  const n = Math.max(0, Math.min(Math.floor(Number.isFinite(limit) ? limit : 40), MAX_LIMIT));
  const q = (query ?? "").trim().toLowerCase();
  if (!q) return all.slice(0, n);
  const starts: string[] = [];
  const contains: string[] = [];
  for (const name of all) {
    if (name.startsWith(q)) starts.push(name);
    else if (name.includes(q)) contains.push(name);
  }
  return starts.concat(contains).slice(0, n);
}

export function getIconSvg(name: string): string | null {
  if (!isKnownIcon(name)) return null;
  try {
    const raw = fs.readFileSync(path.join(ICON_DIR, `${name}.svg`), "utf8");
    return raw
      .replace(/<!--[\s\S]*?-->\s*/g, "")
      .replace(/stroke="(?!none")[^"]*"/g, 'stroke="currentColor"')
      .trim();
  } catch {
    return null;
  }
}

export function resolveIconSvgs(names: Iterable<string | null | undefined>): Map<string, string> {
  const svgs = new Map<string, string>();
  for (const name of names) {
    if (!name || svgs.has(name)) continue;
    const svg = getIconSvg(name);
    if (svg) svgs.set(name, svg);
  }
  return svgs;
}
