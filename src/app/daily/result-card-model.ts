import { errorText, type ApiError } from "../../lib/client/api";
import type { DiffLine, DraftResult, PostLength, VariantItem } from "./helpers";

export type Busy = "variants" | "select-variant" | "length" | "humanise" | "lint" | "pick" | "export";
export type BodyDiff = { before: string; after: string; changes: string[] };

export const LENGTH_OPTIONS: Array<{ value: PostLength; label: string }> = [
  { value: "short", label: "Short" },
  { value: "medium", label: "Standard (Medium)" },
  { value: "long", label: "Long" },
];
export const RATING_OPTIONS = ["Heavy rewrite", "Major edits", "Light edits", "Minor tweak", "Ready as-is"].map((t, i) => ({
  value: i + 1,
  label: `${i + 1} — ${t}`,
}));
export const TONE = {
  ok: "border-success-border bg-success-bg text-success-text",
  warn: "border-warning-border bg-warning-bg text-warning-text",
  bad: "border-danger-border bg-danger-bg text-danger-text",
};
export const CAP = "text-xs font-medium uppercase text-muted";
export const MUTED_PILL = "rounded-full border border-border bg-background px-2.5 py-0.5 text-xs";

export const str = (v: unknown, fallback: string) => (typeof v === "string" ? v : fallback);
export const errMsg = (data: ApiError) => errorText(data, "Something went wrong.");

export type InitialVariants = { list: VariantItem[]; count: number; selected: number | null; note: string };

export function initialVariants(r: Pick<DraftResult, "variants" | "selected_variant_index">): InitialVariants {
  const list = Array.isArray(r.variants) ? r.variants : [];
  const count = typeof r.variants === "number" ? r.variants : list.length;
  const note =
    list.length === 0 && count > 0
      ? `${count} variant(s) were saved with this draft. Click "Generate variants" to view and compare options side by side.`
      : "";
  return { list, count, selected: r.selected_variant_index ?? list[0]?.variant_index ?? null, note };
}

export function shouldLoadSavedVariants(listLength: number, count: number, date: string, path: string): boolean {
  return !(listLength > 0 || count === 0 || !date || path === "");
}

export function parseRating(value: string): number | null {
  const val = Number(value);
  return Number.isInteger(val) && val >= 1 && val <= 5 ? val : null;
}

export function exportedPath(path: unknown): string {
  return typeof path === "string" ? `content/${path}` : "";
}

export function diffLineClass(type: DiffLine["type"]): string {
  if (type === "removed") return "bg-danger-bg text-danger-text";
  if (type === "added") return "bg-success-bg text-success-text";
  return "text-muted";
}

export function diffLineMark(type: DiffLine["type"]): string {
  if (type === "removed") return "-";
  if (type === "added") return "+";
  return " ";
}
