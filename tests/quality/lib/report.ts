import fs from "node:fs";
import path from "node:path";
import type { TestInfo } from "@playwright/test";

export type Numbers = Record<string, number>;

export type Entry = {
  check: string;
  state: string;
  variant: string;
  numbers: Numbers;
  failures: string[];
  note?: string;
};

const LIMIT = 12;

export function ledgerDir(info: TestInfo): string {
  return path.join(info.project.outputDir, "quality");
}

export function format(numbers: Numbers): string {
  return Object.entries(numbers)
    .map(([key, value]) => `${key.replace(/^max:/, "")}=${Number.isInteger(value) ? value : value.toFixed(4)}`)
    .join(" ");
}

export function record(info: TestInfo, entry: Entry): string[] {
  const status = entry.failures.length === 0 ? "pass" : "FAIL";
  const line = `${entry.state} ${entry.variant} ${status} ${format(entry.numbers)}${entry.note ? ` ${entry.note}` : ""}`;
  info.annotations.push({ type: `quality:${entry.check}`, description: line });
  console.log(`[quality:${entry.check}] ${line}`);
  fs.mkdirSync(ledgerDir(info), { recursive: true });
  fs.appendFileSync(path.join(ledgerDir(info), `${entry.check}.jsonl`), `${JSON.stringify(entry)}\n`);
  const shown = entry.failures.slice(0, LIMIT);
  if (entry.failures.length > LIMIT) shown.push(`and ${entry.failures.length - LIMIT} more`);
  return shown;
}

export function readLedger(dir: string): Entry[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((file) => file.endsWith(".jsonl"))
    .sort()
    .flatMap((file) =>
      fs
        .readFileSync(path.join(dir, file), "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line) as Entry),
    );
}

export function totals(entries: Entry[]): Numbers {
  const out: Numbers = {};
  for (const entry of entries) {
    for (const [key, value] of Object.entries(entry.numbers)) {
      if (key.startsWith("max:")) out[key] = Math.max(out[key] ?? 0, value);
      else out[key] = (out[key] ?? 0) + value;
    }
  }
  return out;
}

export function mergeViews(found: { view: string; text: string }[]): string[] {
  const merged = new Map<string, string[]>();
  for (const { view, text } of found) merged.set(text, [...(merged.get(text) ?? []), view]);
  return Array.from(merged, ([text, views]) => `[${Array.from(new Set(views)).join(",")}] ${text}`);
}
