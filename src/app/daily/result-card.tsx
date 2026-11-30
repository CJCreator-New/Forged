"use client";

import { useEffect, useState } from "react";
import {
  computeLineDiff,
  formatExportError,
  type DraftResult,
  type Issue,
  type PostLength,
  type VariantItem,
} from "./helpers";

const PLATFORM_NAMES: Record<string, string> = {
  linkedin: "LinkedIn",
  instagram: "Instagram",
  facebook: "Facebook",
};

const NOTE_TEXT: Record<string, string> = {
  voice_missing: "No voice file found, so the draft uses a neutral voice.",
  humanise_failed: "The natural-sounding rewrite did not work, so the first draft is kept.",
  length_miss: "The draft is outside the target length.",
  variant_dropped: "One alternative version was dropped because it changed a number.",
  variants_failed: "Alternative versions could not be made.",
};

const LENGTH_OPTIONS: Array<{ value: PostLength; label: string }> = [
  { value: "short", label: "Short" },
  { value: "medium", label: "Standard (Medium)" },
  { value: "long", label: "Long" },
];

const RATING_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 1, label: "1 — Heavy rewrite" },
  { value: 2, label: "2 — Major edits" },
  { value: 3, label: "3 — Light edits" },
  { value: 4, label: "4 — Minor tweak" },
  { value: 5, label: "5 — Ready as-is" },
];

function noteText(n: string): string {
  if (n.startsWith("error:")) return "This platform failed. Nothing was saved for it.";
  return NOTE_TEXT[n] ?? n;
}

async function callJson(
  url: string,
  method: "POST" | "PATCH",
  body: unknown,
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  try {
    const res = await fetch(url, {
      method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: "Could not reach the app. Is it still running?" } };
  }
}

function errMsg(data: Record<string, unknown>): string {
  return typeof data.error === "string" ? data.error : "Something went wrong.";
}

function parseIssues(items: unknown): Issue[] {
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

type ResultCardProps = {
  r: DraftResult;
  date: string;
  usedTopic: string;
  picked: string;
  defaultLength: PostLength;
};

export default function ResultCard({ r, date, usedTopic, picked, defaultLength }: ResultCardProps) {
  const initialVariants = Array.isArray(r.variants) ? r.variants : [];
  const initialVariantCount = typeof r.variants === "number" ? r.variants : initialVariants.length;

  const [currentBody, setCurrentBody] = useState(r.body);
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);

  const [activeLength, setActiveLength] = useState<PostLength>(r.length ?? defaultLength);
  const [selectedLength, setSelectedLength] = useState<PostLength>(r.length ?? defaultLength);
  const [lengthNote, setLengthNote] = useState("");

  const [hard, setHard] = useState<Issue[]>(r.hard);
  const [soft, setSoft] = useState<Issue[]>(r.soft);
  const [passed, setPassed] = useState<boolean>(r.passed);

  const [variants, setVariants] = useState<VariantItem[]>(initialVariants);
  const [selectedVariantIndex, setSelectedVariantIndex] = useState<number | null>(
    r.selected_variant_index ?? (initialVariants[0]?.variant_index ?? null),
  );
  const [variantNote, setVariantNote] = useState(
    initialVariants.length === 0 && initialVariantCount > 0
      ? `${initialVariantCount} variant(s) were saved with this draft. Click "Generate variants" to view and compare options side by side.`
      : "",
  );

  const [beforeBody, setBeforeBody] = useState<string | null>(r.rawBody ?? null);
  const [afterBody, setAfterBody] = useState<string | null>(r.rawBody ? r.body : null);
  const [humaniseChanges, setHumaniseChanges] = useState<string[]>([]);
  const [humaniseNote, setHumaniseNote] = useState("");
  const [showDiff, setShowDiff] = useState(Boolean(r.rawBody));

  const [reviewRequired, setReviewRequired] = useState(Boolean(r.review_required));
  const [reviewed, setReviewed] = useState(r.status === "reviewed");
  const [exported, setExported] = useState(r.status === "exported");
  const [exportPath, setExportPath] = useState<string | null>(null);
  const [editRating, setEditRating] = useState<number | null>(
    typeof r.edit_rating === "number" ? r.edit_rating : null,
  );

  const [busy, setBusy] = useState<
    "" | "variants" | "select-variant" | "length" | "humanise" | "lint" | "pick" | "export"
  >("");
  const [cardError, setCardError] = useState("");
  const [cardStatus, setCardStatus] = useState("");

  useEffect(() => {
    if (initialVariants.length > 0 || initialVariantCount === 0 || !date || r.path === "") return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(
          `/api/pick?date=${encodeURIComponent(date)}&platform=${encodeURIComponent(r.platform)}`,
        );
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          variants?: Array<{
            variant_index: number;
            selected?: boolean;
            body: string;
            data?: { lint?: { hard?: unknown; soft?: unknown } };
          }>;
        };
        if (cancelled || !Array.isArray(data.variants) || data.variants.length === 0) return;
        const mapped: VariantItem[] = data.variants.map((v) => {
          const vHard = parseIssues(v.data?.lint?.hard);
          const vSoft = parseIssues(v.data?.lint?.soft);
          return {
            variant_index: v.variant_index,
            hook: v.body.split(/\r?\n/)[0] ?? "",
            body: v.body,
            lint: { hard: vHard, soft: vSoft, passed: vHard.length === 0 },
          };
        });
        setVariants(mapped);
        const sel = data.variants.find((v) => v.selected);
        if (sel) setSelectedVariantIndex(sel.variant_index);
        setVariantNote("");
      } catch {
        // Keep fallback note if GET /api/pick fails.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [date, initialVariantCount, initialVariants.length, r.path, r.platform]);

  function applyLintResult(lint: unknown) {
    if (!lint || typeof lint !== "object") return;
    const obj = lint as { hard?: unknown; soft?: unknown; passed?: boolean };
    const nextHard = parseIssues(obj.hard);
    const nextSoft = parseIssues(obj.soft);
    const nextPassed = typeof obj.passed === "boolean" ? obj.passed : nextHard.length === 0;
    setHard(nextHard);
    setSoft(nextSoft);
    setPassed(nextPassed);
  }

  async function handleCopy() {
    if (!currentBody) return;
    try {
      await navigator.clipboard.writeText(currentBody);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCardError("Could not copy to clipboard.");
    }
  }

  async function runLint(bodyToLint: string, nextReviewRequired = reviewRequired) {
    const res = await callJson("/api/lint", "POST", {
      platform: r.platform,
      body: bodyToLint,
      length: activeLength,
      reviewRequired: nextReviewRequired,
    });
    if (res.ok) {
      applyLintResult(res.data);
    } else {
      setCardError(errMsg(res.data));
    }
  }

  async function handleRelint() {
    if (busy) return;
    setCardError("");
    setCardStatus("");
    setBusy("lint");
    await runLint(currentBody, reviewRequired);
    setBusy("");
    setCardStatus("Lint updated.");
  }

  async function handleGenerateVariants() {
    if (busy) return;
    setCardError("");
    setCardStatus("");
    setVariantNote("");
    setBusy("variants");
    const res = await callJson("/api/variants", "POST", {
      date,
      platform: r.platform,
      body: currentBody,
      topic: usedTopic,
      angle: picked,
      length: activeLength,
    });
    setBusy("");
    if (!res.ok) {
      setCardError(errMsg(res.data));
      return;
    }
    if (res.data.skipped === true) {
      setVariantNote(
        typeof res.data.reason === "string"
          ? res.data.reason
          : "Variants are turned off (set to 1 in Settings).",
      );
      return;
    }
    const list = Array.isArray(res.data.variants) ? (res.data.variants as VariantItem[]) : [];
    setVariants(list);
    setSelectedVariantIndex(null);
    if (list.length === 0) {
      setVariantNote("No variants were returned.");
    }
  }

  async function handleSelectVariant(v: VariantItem) {
    if (busy) return;
    setCardError("");
    setCardStatus("");
    setBusy("select-variant");
    const res = await callJson("/api/pick", "PATCH", {
      date,
      platform: r.platform,
      selected_variant_index: v.variant_index,
    });
    setBusy("");
    if (!res.ok) {
      setCardError(errMsg(res.data));
      return;
    }
    const promotedBody = typeof res.data.body === "string" ? res.data.body : v.body;
    const nestedLint = (res.data.data as { lint?: unknown } | undefined)?.lint;
    setSelectedVariantIndex(v.variant_index);
    setCurrentBody(promotedBody);
    applyLintResult(res.data.lint ?? nestedLint ?? v.lint);
    setCardStatus(`Selected variant ${v.variant_index}.`);
  }

  async function handleRegenerateLength() {
    if (busy) return;
    setCardError("");
    setCardStatus("");
    setLengthNote("");
    setBusy("length");
    const res = await callJson("/api/length", "POST", {
      date,
      platform: r.platform,
      length: selectedLength,
      topic: usedTopic,
      angle: picked,
    });
    setBusy("");
    if (!res.ok) {
      setCardError(errMsg(res.data));
      return;
    }
    const nextLength = (res.data.length as PostLength | undefined) ?? selectedLength;
    const nextBody = typeof res.data.body === "string" ? res.data.body : currentBody;
    setActiveLength(nextLength);
    setCurrentBody(nextBody);
    if (res.data.lint) {
      applyLintResult(res.data.lint);
    } else {
      await runLint(nextBody, reviewRequired);
    }
    if (typeof res.data.previousPath === "string" && res.data.previousPath !== "") {
      setLengthNote(`Previous version kept at content/${res.data.previousPath}.`);
    }
    setCardStatus(`Regenerated at ${nextLength} length.`);
  }

  async function handleHumanise() {
    if (busy) return;
    setCardError("");
    setCardStatus("");
    setHumaniseNote("");
    const previousText = currentBody;
    setBusy("humanise");
    const res = await callJson("/api/humanise", "POST", {
      text: previousText,
      date,
      platform: r.platform,
    });
    if (!res.ok) {
      setBusy("");
      setCardError(errMsg(res.data));
      return;
    }
    if (res.data.skipped === true) {
      setBusy("");
      setHumaniseNote(
        typeof res.data.reason === "string" ? res.data.reason : "Humanise pass is turned off in Settings.",
      );
      return;
    }
    if (res.data.keptNumbers === false) {
      setBusy("");
      setHumaniseNote("Humanise rewrite changed a number in the post, so the original draft was kept.");
      return;
    }
    const rewrite = typeof res.data.rewrite === "string" ? res.data.rewrite : "";
    if (!rewrite) {
      setBusy("");
      setHumaniseNote("No rewrite was returned.");
      return;
    }
    setBeforeBody(previousText);
    setAfterBody(rewrite);
    setCurrentBody(rewrite);
    setHumaniseChanges(
      Array.isArray(res.data.changes) ? (res.data.changes.filter((c): c is string => typeof c === "string")) : [],
    );
    setShowDiff(true);
    if (res.data.lint) {
      applyLintResult(res.data.lint);
    } else {
      await runLint(rewrite, reviewRequired);
    }
    setBusy("");
    setCardStatus("Humanise pass applied.");
  }

  async function handleReviewRequiredChange(nextRequired: boolean) {
    if (busy) return;
    setCardError("");
    setCardStatus("");
    const nextReviewed = nextRequired ? reviewed : false;
    const nextStatus = nextRequired && nextReviewed ? "reviewed" : "draft";
    setBusy("pick");
    const res = await callJson("/api/pick", "PATCH", {
      date,
      platform: r.platform,
      review_required: nextRequired,
      status: nextStatus,
    });
    if (!res.ok) {
      setBusy("");
      setCardError(errMsg(res.data));
      return;
    }
    setReviewRequired(nextRequired);
    setReviewed(nextReviewed);
    setExported(false);
    setExportPath(null);
    await runLint(currentBody, nextRequired);
    setBusy("");
    setCardStatus(nextRequired ? "Marked as requiring review." : "Review requirement cleared.");
  }

  async function handleReviewedChange(nextReviewed: boolean) {
    if (busy) return;
    setCardError("");
    setCardStatus("");
    const nextStatus = nextReviewed ? "reviewed" : "draft";
    setBusy("pick");
    const res = await callJson("/api/pick", "PATCH", {
      date,
      platform: r.platform,
      review_required: reviewRequired,
      status: nextStatus,
    });
    setBusy("");
    if (!res.ok) {
      setCardError(errMsg(res.data));
      return;
    }
    setReviewed(nextReviewed);
    setExported(false);
    setExportPath(null);
    setCardStatus(nextReviewed ? "Marked as reviewed." : "Marked as draft.");
  }

  async function handleExportPost() {
    if (busy) return;
    setCardError("");
    setCardStatus("");
    setBusy("export");
    const res = await callJson("/api/export/post", "POST", {
      date,
      channel: r.platform,
    });
    setBusy("");
    if (!res.ok) {
      setCardError(formatExportError(res.data));
      return;
    }
    const pathStr = typeof res.data.path === "string" ? `content/${res.data.path}` : "";
    setExported(true);
    setExportPath(pathStr || null);
    setCardStatus(
      pathStr ? `Exported to ${pathStr} (status: exported).` : "Exported (status: exported).",
    );
  }

  async function handleEditRatingChange(nextRating: number) {
    if (busy) return;
    setCardError("");
    setCardStatus("");
    setBusy("pick");
    const res = await callJson("/api/pick", "PATCH", {
      date,
      platform: r.platform,
      edit_rating: nextRating,
    });
    setBusy("");
    if (!res.ok) {
      setCardError(errMsg(res.data));
      return;
    }
    setEditRating(nextRating);
    setCardStatus(`Saved edit rating (${nextRating}/5).`);
  }

  const diffLines = beforeBody !== null && afterBody !== null ? computeLineDiff(beforeBody, afterBody) : [];
  const variantColsClass =
    variants.length >= 3 ? "grid grid-cols-1 gap-3 md:grid-cols-3" : "grid grid-cols-1 gap-3 md:grid-cols-2";

  const btnSecondary =
    "min-h-[36px] rounded-lg border border-border-strong bg-background px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:border-accent/60 hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50";

  return (
    <li className="rounded-xl border border-border bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-semibold text-foreground">{PLATFORM_NAMES[r.platform] ?? r.platform}</h3>
          <span className="rounded-full border border-border bg-background px-2.5 py-0.5 text-xs text-muted">
            {activeLength}
          </span>
          {r.path !== "" && (
            <span className="rounded-full border border-border bg-background px-2.5 py-0.5 text-xs tabular-nums text-muted">
              {currentBody.length} chars
            </span>
          )}
          {reviewRequired && (
            <span
              className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                reviewed
                  ? "border-success-border bg-success-bg text-success-text"
                  : "border-warning-border bg-warning-bg text-warning-text"
              }`}
            >
              {reviewed ? "Reviewed" : "Needs review"}
            </span>
          )}
          {exported && (
            <span className="rounded-full border border-accent/40 bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent-text">
              Exported
            </span>
          )}
        </div>
        {r.path !== "" && (
          <p
            className={`rounded-full border px-2.5 py-0.5 text-xs ${
              passed
                ? "border-success-border bg-success-bg text-success-text"
                : "border-danger-border bg-danger-bg text-danger-text"
            }`}
          >
            Check result:{" "}
            <strong className={passed ? "text-success-text" : "text-danger-text"}>
              {passed ? "Passed" : "Needs a fix"}
            </strong>
          </p>
        )}
      </div>

      {r.path === "" ? (
        <p className="mt-2 text-sm text-danger-text">This draft could not be made.</p>
      ) : (
        <>
          {hard.length > 0 && (
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-danger-text">
              {hard.map((i) => (
                <li key={i.id + i.message}>{i.message}</li>
              ))}
            </ul>
          )}
          {soft.length > 0 && (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">
              {soft.map((i) => (
                <li key={i.id + i.message}>{i.message}</li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-muted">Saved as content/{r.path}</p>
        </>
      )}

      {r.notes.length > 0 && (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">
          {r.notes.map((n) => (
            <li key={n}>{noteText(n)}</li>
          ))}
        </ul>
      )}

      {r.path !== "" && (
        <div className="mt-4 flex flex-col gap-4">
          {/* Body display or inline edit */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-xs font-medium uppercase tracking-wide text-muted">Draft body</span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  disabled={!currentBody}
                  className="inline-flex min-h-[32px] items-center rounded px-2 py-1 text-xs font-medium text-muted underline hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"
                >
                  {copied ? "Copied" : "Copy"}
                </button>
                <button
                  type="button"
                  onClick={() => setEditing((v) => !v)}
                  className="inline-flex min-h-[32px] items-center rounded px-2 py-1 text-xs font-medium text-muted underline hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                >
                  {editing ? "Done editing" : "Edit text"}
                </button>
              </div>
            </div>
            {editing ? (
              <textarea
                aria-label={`${PLATFORM_NAMES[r.platform] ?? r.platform} draft body`}
                value={currentBody}
                onChange={(e) => setCurrentBody(e.target.value)}
                rows={8}
                className="w-full rounded-lg border border-border-strong bg-background p-3.5 font-mono text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              />
            ) : (
              currentBody !== "" && (
                <pre className="whitespace-pre-wrap break-words rounded-lg border border-border bg-background p-3.5 text-sm text-foreground">
                  {currentBody}
                </pre>
              )
            )}
          </div>

          {/* Action bar: Humanise, Re-lint, Generate variants, Length switcher */}
          <div className="flex flex-wrap items-end gap-3 border-t border-border pt-4">
            <button type="button" onClick={handleHumanise} disabled={busy !== ""} className={btnSecondary}>
              {busy === "humanise" ? "Humanising..." : "Humanise"}
            </button>
            <button type="button" onClick={handleRelint} disabled={busy !== ""} className={btnSecondary}>
              {busy === "lint" ? "Linting..." : "Re-lint"}
            </button>
            <button type="button" onClick={handleGenerateVariants} disabled={busy !== ""} className={btnSecondary}>
              {busy === "variants" ? "Generating variants..." : "Generate variants"}
            </button>

            <div className="flex flex-wrap items-end gap-2">
              <div>
                <label htmlFor={`len-${r.platform}`} className="mb-1 block text-xs font-medium text-muted">
                  Length
                </label>
                <select
                  id={`len-${r.platform}`}
                  value={selectedLength}
                  onChange={(e) => setSelectedLength(e.target.value as PostLength)}
                  disabled={busy !== ""}
                  className="min-h-[36px] rounded-lg border border-border-strong bg-background px-2.5 py-1.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                >
                  {LENGTH_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <button type="button" onClick={handleRegenerateLength} disabled={busy !== ""} className={btnSecondary}>
                {busy === "length" ? "Regenerating..." : "Regenerate at length"}
              </button>
            </div>

            {beforeBody !== null && afterBody !== null && (
              <button
                type="button"
                onClick={() => setShowDiff((v) => !v)}
                className={btnSecondary}
              >
                {showDiff ? "Hide diff" : "Show before/after diff"}
              </button>
            )}
            <button
              type="button"
              onClick={handleExportPost}
              disabled={busy !== "" || !date}
              className="min-h-[36px] rounded-lg bg-accent px-3.5 py-1.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"
            >
              {busy === "export" ? "Exporting..." : "Export Post"}
            </button>
          </div>

          {/* Informative notes & errors */}
          {cardError && (
            <p
              role="alert"
              className="rounded-lg border border-danger-border bg-danger-bg p-2.5 text-sm text-danger-text"
            >
              {cardError}
            </p>
          )}
          {humaniseNote && (
            <p
              role="status"
              className="rounded-lg border border-warning-border bg-warning-bg p-2.5 text-sm text-warning-text"
            >
              {humaniseNote}
            </p>
          )}
          {lengthNote && (
            <p role="status" className="text-xs text-muted">
              {lengthNote}
            </p>
          )}
          {variantNote && (
            <p
              role="status"
              className="rounded-lg border border-border bg-background p-2.5 text-sm text-muted"
            >
              {variantNote}
            </p>
          )}
          {cardStatus && (
            <p role="status" className="text-xs text-success-text">
              {cardStatus}
            </p>
          )}
          {exportPath && (
            <p className="text-xs text-muted">
              Exported file: <code className="text-foreground">{exportPath}</code>
            </p>
          )}

          {/* S3.3 Humanise Before vs After Diff */}
          {showDiff && beforeBody !== null && afterBody !== null && (
            <div className="rounded-lg border border-border bg-background p-3.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-medium text-foreground">Humanise before vs after</h4>
              </div>
              <div className="mt-2 grid grid-cols-1 gap-3 md:grid-cols-2">
                <div>
                  <p className="text-xs font-medium uppercase text-muted">Before</p>
                  <pre className="mt-1 whitespace-pre-wrap break-words rounded-lg border border-border bg-surface p-2.5 text-xs text-foreground">
                    {beforeBody}
                  </pre>
                </div>
                <div>
                  <p className="text-xs font-medium uppercase text-muted">After</p>
                  <pre className="mt-1 whitespace-pre-wrap break-words rounded-lg border border-border bg-surface p-2.5 text-xs text-foreground">
                    {afterBody}
                  </pre>
                </div>
              </div>
              {diffLines.length > 0 && (
                <div className="mt-3">
                  <p className="text-xs font-medium uppercase text-muted">Line diff</p>
                  <div className="mt-1 max-h-48 overflow-y-auto rounded-lg border border-border bg-surface p-2 font-mono text-xs">
                    {diffLines.map((line, idx) => (
                      <div
                        key={idx}
                        className={
                          line.type === "removed"
                            ? "bg-danger-bg text-danger-text"
                            : line.type === "added"
                              ? "bg-success-bg text-success-text"
                              : "text-muted"
                        }
                      >
                        <span className="mr-2 select-none font-semibold">
                          {line.type === "removed" ? "-" : line.type === "added" ? "+" : " "}
                        </span>
                        {line.text === "" ? " " : line.text}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {humaniseChanges.length > 0 && (
                <div className="mt-3">
                  <p className="text-xs font-medium uppercase text-muted">Changes</p>
                  <ul className="mt-1 list-disc pl-5 text-xs text-muted">
                    {humaniseChanges.map((c, idx) => (
                      <li key={idx}>{c}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* E10 Side-by-side variants */}
          {variants.length > 0 && (
            <div className="border-t border-border pt-4">
              <h4 className="text-sm font-medium text-foreground">Variants comparison</h4>
              <div className={`mt-2 ${variantColsClass}`}>
                {variants.map((v) => {
                  const isSelected = selectedVariantIndex === v.variant_index;
                  const vHard = v.lint?.hard ?? [];
                  const vSoft = v.lint?.soft ?? [];
                  return (
                    <div
                      key={v.variant_index}
                      className={`flex flex-col justify-between rounded-lg border p-3.5 ${
                        isSelected
                          ? "border-accent bg-accent-soft ring-1 ring-accent"
                          : "border-border bg-background"
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold uppercase text-muted">
                            Variant {v.variant_index}
                          </span>
                          {isSelected && (
                            <span className="rounded bg-accent px-2 py-0.5 text-xs font-medium text-white">
                              Selected
                            </span>
                          )}
                        </div>
                        {v.hook && (
                          <p className="mt-1.5 text-xs font-medium text-foreground">Hook: {v.hook}</p>
                        )}
                        <pre className="mt-2 whitespace-pre-wrap break-words rounded border border-border bg-surface p-2.5 text-xs text-foreground">
                          {v.body}
                        </pre>
                        <div className="mt-2 text-xs">
                          <span className={vHard.length === 0 ? "text-success-text" : "text-danger-text"}>
                            Hard issues: {vHard.length}
                          </span>
                          <span className="text-muted">{" · "}</span>
                          <span className="text-muted">Soft warnings: {vSoft.length}</span>
                        </div>
                        {vHard.length > 0 && (
                          <ul className="mt-1 list-disc pl-4 text-xs text-danger-text">
                            {vHard.map((issue) => (
                              <li key={issue.id + issue.message}>{issue.message}</li>
                            ))}
                          </ul>
                        )}
                        {vSoft.length > 0 && (
                          <ul className="mt-1 list-disc pl-4 text-xs text-muted">
                            {vSoft.map((issue) => (
                              <li key={issue.id + issue.message}>{issue.message}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSelectVariant(v)}
                        disabled={busy !== "" || isSelected}
                        className="mt-3 min-h-[36px] rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-accent/60 hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"
                      >
                        {isSelected ? "Selected" : "Select variant"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* S5.2 Review required & S5.3 Edit rating */}
          <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex min-h-[36px] cursor-pointer items-center gap-2 text-sm text-foreground">
                <input
                  type="checkbox"
                  checked={reviewRequired}
                  disabled={busy !== ""}
                  onChange={(e) => handleReviewRequiredChange(e.target.checked)}
                  className="h-4 w-4 rounded border-border-strong bg-background accent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                />
                Review required (HR / Healthcare check)
              </label>
              {reviewRequired && (
                <label className="flex min-h-[36px] cursor-pointer items-center gap-2 text-sm text-foreground">
                  <input
                    type="checkbox"
                    checked={reviewed}
                    disabled={busy !== ""}
                    onChange={(e) => handleReviewedChange(e.target.checked)}
                    className="h-4 w-4 rounded border-border-strong bg-background accent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                  />
                  Mark as reviewed
                </label>
              )}
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor={`rating-${r.platform}`} className="text-sm font-medium text-foreground">
                Edit rating
              </label>
              <select
                id={`rating-${r.platform}`}
                value={editRating === null ? "" : String(editRating)}
                disabled={busy !== ""}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isInteger(val) && val >= 1 && val <= 5) {
                    void handleEditRatingChange(val);
                  }
                }}
                className="min-h-[36px] rounded-lg border border-border-strong bg-background px-2.5 py-1.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              >
                <option value="" disabled>
                  Select 1–5
                </option>
                {RATING_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}
    </li>
  );
}
