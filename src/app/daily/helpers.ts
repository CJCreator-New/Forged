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

type RankedAngleInsight = {
  topic: string;
  format: string;
  angle?: string;
  reason: string;
  score?: number;
  count?: number;
  avgReach?: number;
  avgEditRating?: number;
};

export type PerfInsights = {
  active: boolean;
  loggedCount: number;
  threshold: number;
  ranked: RankedAngleInsight[];
};

/**
 * Parses `GET /api/perf` response defensively. Returns `null` if unavailable,
 * inactive (`active !== true`), or if `ranked` has no usable entries.
 */
export function parsePerfInsights(data: unknown): PerfInsights | null {
  if (!data || typeof data !== "object") return null;
  const obj = data as Record<string, unknown>;
  if (obj.active !== true || obj.enabled === false) return null;

  const loggedCount = typeof obj.loggedCount === "number" ? obj.loggedCount : 0;
  const threshold = typeof obj.threshold === "number" ? obj.threshold : 20;
  if (loggedCount < threshold) return null;
  if (!Array.isArray(obj.ranked) || obj.ranked.length === 0) return null;

  const ranked: RankedAngleInsight[] = [];
  for (const item of obj.ranked) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const topic = typeof r.topic === "string" ? r.topic.trim() : "";
    const angle = typeof r.angle === "string" ? r.angle.trim() : "";
    const format = typeof r.format === "string" ? r.format.trim() : "";
    const reason =
      typeof r.reason === "string"
        ? r.reason.trim()
        : Array.isArray(r.reasons)
          ? r.reasons.filter((x): x is string => typeof x === "string").join("; ").trim()
          : "";

    if (!topic && !angle && !reason) continue;
    ranked.push({
      topic: topic || angle,
      format: format || "post",
      ...(angle ? { angle } : {}),
      reason,
      ...(typeof r.score === "number"
        ? { score: r.score }
        : typeof r.avgScore === "number"
          ? { score: r.avgScore }
          : {}),
      ...(typeof r.count === "number" ? { count: r.count } : {}),
      ...(typeof r.avgReach === "number" ? { avgReach: r.avgReach } : {}),
      ...(typeof r.avgEditRating === "number" ? { avgEditRating: r.avgEditRating } : {}),
    });
  }

  if (ranked.length === 0) return null;
  return { active: true, loggedCount, threshold, ranked };
}

/** Formats a clear validation error message from `POST /api/export/post`. */
export function formatExportError(data: Record<string, unknown>): string {
  if (Array.isArray(data.reasons)) {
    const reasons = data.reasons.filter((x): x is string => typeof x === "string" && x.trim() !== "");
    if (reasons.length > 0) return reasons.join(" ");
  }
  return typeof data.error === "string" && data.error.trim() !== ""
    ? data.error
    : "Could not export the post.";
}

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

const NOTE_TEXT: Record<string, string> = {
  voice_missing: "No voice file found, so the draft uses a neutral voice.",
  humanise_failed: "The natural-sounding rewrite did not work, so the first draft is kept.",
  length_miss: "The draft is outside the target length.",
  variant_dropped: "One alternative version was dropped because it changed a number.",
  variants_failed: "Alternative versions could not be made.",
};

/** Plain-language text for a draft note code. */
export function noteText(n: string): string {
  if (n.startsWith("error:")) return "This platform failed. Nothing was saved for it.";
  return NOTE_TEXT[n] ?? n;
}

/** Lint issues arrive as `"ID: message"` strings or `{ id, message }` objects. */
export function parseIssues(items: unknown): Issue[] {
  if (!Array.isArray(items)) return [];
  const out: Issue[] = [];
  for (const item of items) {
    if (typeof item === "string") {
      const idx = item.indexOf(":");
      if (idx > 0) {
        out.push({ id: item.slice(0, idx).trim(), message: item.slice(idx + 1).trim() });
      } else {
        out.push({ id: "LINT", message: item });
      }
    } else if (item && typeof item === "object") {
      const obj = item as { id?: unknown; message?: unknown };
      if (typeof obj.message === "string") {
        out.push({ id: typeof obj.id === "string" ? obj.id : "LINT", message: obj.message });
      }
    }
  }
  return out;
}

export type LintState = { hard: Issue[]; soft: Issue[]; passed: boolean };

/** Lint result from any route, or null when the value is not an object. */
export function parseLint(lint: unknown): LintState | null {
  if (!lint || typeof lint !== "object") return null;
  const obj = lint as { hard?: unknown; soft?: unknown; passed?: unknown };
  const hard = parseIssues(obj.hard);
  return { hard, soft: parseIssues(obj.soft), passed: typeof obj.passed === "boolean" ? obj.passed : hard.length === 0 };
}

type SavedVariant = { variant_index: number; selected?: boolean; body: string; data?: { lint?: { hard?: unknown; soft?: unknown } } };

/** Variants saved with a draft (`GET /api/pick`), mapped for the comparison grid. */
export function mapSavedVariants(variants: SavedVariant[]): VariantItem[] {
  return variants.map((v) => {
    const hard = parseIssues(v.data?.lint?.hard);
    return {
      variant_index: v.variant_index,
      hook: v.body.split(/\r?\n/)[0] ?? "",
      body: v.body,
      lint: { hard, soft: parseIssues(v.data?.lint?.soft), passed: hard.length === 0 },
    };
  });
}
