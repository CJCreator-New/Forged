import { parseLint } from "../../lib/client/parsers";
import type { DraftItem, PickedDraftItem, ResponseOf, SavedVariant, VariantItem } from "../../lib/schemas/api";
import type { PostLength, PostStatus } from "../../lib/schemas/enums";

export type { PostLength, VariantItem };

export type Angle = ResponseOf<"POST /api/ideas">["angles"][number];

export type DraftResult = Omit<DraftItem, "variants"> &
  Partial<Pick<PickedDraftItem, "rawBody">> & {
    variants: number | VariantItem[];
    length?: PostLength;
    review_required?: boolean;
    status?: PostStatus;
    edit_rating?: number | null;
    selected_variant_index?: number;
  };

export type DiffLine = {
  type: "same" | "removed" | "added";
  text: string;
};

export function extractIdeaSlug(ideasPath: string): string {
  return ideasPath
    .replace(/^content\//, "")
    .replace(/^ideas\/\d{4}-\d{2}-\d{2}-/, "")
    .replace(/\.md$/, "");
}

export function buildCarouselHref(params: { date: string; topic: string; angle: string }): string {
  const qs = new URLSearchParams({
    date: params.date,
    topic: params.topic,
    angle: params.angle,
    format: "carousel",
  });
  return `/carousel?${qs.toString()}`;
}

type DraftPayload = { draftResults?: DraftResult[] | { results?: DraftResult[] }; results?: DraftResult[] };

export function normalizeDraftResults(data: DraftPayload): DraftResult[] | null {
  const nested = data.draftResults;
  if (Array.isArray(nested)) return nested;
  if (nested && typeof nested === "object" && Array.isArray(nested.results)) return nested.results;
  if (Array.isArray(data.results)) return data.results;
  return null;
}

export function computeLineDiff(before: string, after: string): DiffLine[] {
  const a = before.split(/\r?\n/);
  const b = after.split(/\r?\n/);
  const m = a.length;
  const n = b.length;

  const dp: number[][] = Array.from({ length: m + 1 }, () => Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      out.push({ type: "same", text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ type: "removed", text: a[i] });
      i++;
    } else {
      out.push({ type: "added", text: b[j] });
      j++;
    }
  }
  while (i < m) {
    out.push({ type: "removed", text: a[i] });
    i++;
  }
  while (j < n) {
    out.push({ type: "added", text: b[j] });
    j++;
  }
  return out;
}

const NOTE_TEXT: Record<string, string> = {
  voice_missing: "No voice file found, so the draft uses a neutral voice.",
  humanise_failed: "The natural-sounding rewrite did not work, so the first draft is kept.",
  length_miss: "The draft is outside the target length.",
  variant_dropped: "One alternative version was dropped because it changed a number.",
  variants_failed: "Alternative versions could not be made.",
};

export function noteText(n: string): string {
  if (n.startsWith("error:")) return "This channel failed. Nothing was saved for it.";
  return NOTE_TEXT[n] ?? n;
}

export function mapSavedVariants(variants: SavedVariant[]): VariantItem[] {
  return variants.map((v) => {
    const lint = parseLint(v.data.lint);
    const hard = lint?.hard ?? [];
    return {
      variant_index: v.variant_index,
      hook: v.body.split(/\r?\n/)[0] ?? "",
      body: v.body,
      lint: { hard, soft: lint?.soft ?? [], passed: hard.length === 0 },
    };
  });
}

export type SourceLink = { href: string; label: string };

export function sourceLinks(urls: readonly string[] | undefined): SourceLink[] {
  const out: SourceLink[] = [];
  const seen = new Set<string>();
  for (const raw of urls ?? []) {
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      continue;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") continue;
    if (seen.has(url.href)) continue;
    seen.add(url.href);
    out.push({ href: url.href, label: url.hostname.replace(/^www\./, "") });
  }
  return out;
}

export function countLabel(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

export function checksSummary(hard: number, soft: number): string {
  return `${countLabel(hard, "blocking issue", "blocking issues")} · ${countLabel(soft, "warning", "warnings")}`;
}

export function clip(text: string, max: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  return `${flat.slice(0, max - 1).trimEnd()}…`;
}
