import { errorText, type ApiError } from "../../lib/client/api";
import type { DiffLine, DraftResult, PostLength, VariantItem } from "./helpers";

export type Busy = "variants" | "select-variant" | "length" | "humanise" | "lint" | "pick" | "export";
export type Area = "draft" | "checks" | "review" | "file";
export type BodyDiff = { before: string; after: string; changes: string[] };

export const LENGTH_OPTIONS: Array<{ value: PostLength; label: string }> = [
  { value: "short", label: "Short" },
  { value: "medium", label: "Medium" },
  { value: "long", label: "Long" },
];
export const RATING_OPTIONS = ["Heavy rewrite", "Major edits", "Light edits", "Minor tweak", "Ready as-is"].map((label, i) => ({
  value: i + 1,
  label,
}));

export const str = (v: unknown, fallback: string) => (typeof v === "string" ? v : fallback);
export const errMsg = (data: ApiError) => errorText(data, "Something went wrong.");

export function lengthLabel(length: PostLength): string {
  return LENGTH_OPTIONS.find((o) => o.value === length)?.label ?? length;
}

export function draftMeta(length: PostLength, chars: number, variant: number | null): string {
  const parts = [`${lengthLabel(length)} length`, `${chars} ${chars === 1 ? "character" : "characters"}`];
  if (variant !== null) parts.push(`Variant ${variant}`);
  return parts.join(" · ");
}

export type InitialVariants = { list: VariantItem[]; count: number; selected: number | null; note: string };

export function initialVariants(r: Pick<DraftResult, "variants" | "selected_variant_index">): InitialVariants {
  const list = Array.isArray(r.variants) ? r.variants : [];
  const count = typeof r.variants === "number" ? r.variants : list.length;
  const note =
    list.length === 0 && count > 0
      ? `${count} variant(s) were saved with this draft. Select "Variants" to make a fresh set to compare.`
      : "";
  return { list, count, selected: r.selected_variant_index ?? list[0]?.variant_index ?? null, note };
}

export function shouldLoadSavedVariants(listLength: number, count: number, date: string, path: string): boolean {
  return !(listLength > 0 || count === 0 || !date || path === "");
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

export function diffLineWord(type: DiffLine["type"]): string {
  if (type === "removed") return "Removed: ";
  if (type === "added") return "Added: ";
  return "";
}
