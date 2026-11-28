export type PostLength = "short" | "medium" | "long";

export type Issue = { id: string; message: string };

export type VariantItem = {
  variant_index: number;
  hook: string;
  body: string;
  lint: {
    hard: Issue[];
    soft: Issue[];
    passed?: boolean;
  };
};

export type DraftResult = {
  platform: string;
  path: string;
  body: string;
  passed: boolean;
  hard: Issue[];
  soft: Issue[];
  variants: number | VariantItem[];
  humanised: boolean;
  notes: string[];
  rawBody?: string;
  length?: PostLength;
  review_required?: boolean;
  status?: string;
  edit_rating?: number | null;
  selected_variant_index?: number;
};

export type DiffLine = {
  type: "same" | "removed" | "added";
  text: string;
};

/**
 * Extracts the topic slug from an ideas file path returned by `/api/ideas`
 * (e.g. `"ideas/2026-11-28-my-topic.md"` -> `"my-topic"`).
 */
export function extractIdeaSlug(ideasPath: string): string {
  return ideasPath
    .replace(/^content\//, "")
    .replace(/^ideas\/\d{4}-\d{2}-\d{2}-/, "")
    .replace(/\.md$/, "");
}

/** Builds the `/carousel?...` handoff URL from a daily carousel angle. */
export function buildCarouselHref(params: { date: string; topic: string; angle: string }): string {
  const qs = new URLSearchParams({
    date: params.date,
    topic: params.topic,
    angle: params.angle,
    format: "carousel",
  });
  return `/carousel?${qs.toString()}`;
}

/** Normalizes draft results from either `POST /api/pick` or `POST /api/draft`. */
export function normalizeDraftResults(data: Record<string, unknown>): DraftResult[] | null {
  if (Array.isArray(data.draftResults)) {
    return data.draftResults as DraftResult[];
  }
  if (
    data.draftResults &&
    typeof data.draftResults === "object" &&
    Array.isArray((data.draftResults as { results?: unknown }).results)
  ) {
    return (data.draftResults as { results: DraftResult[] }).results;
  }
  if (Array.isArray(data.results)) {
    return data.results as DraftResult[];
  }
  return null;
}

/** Computes a line-by-line LCS diff between `before` and `after`. */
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
