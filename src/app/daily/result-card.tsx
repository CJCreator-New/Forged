"use client";

import { useEffect, useRef, useState } from "react";
import { apiJson, errorText, type Json } from "@/lib/client/api";
import { useAction, useMountLoad } from "@/lib/client/use-action";
import { Alert, Button, Card, Checkbox, Field, Select, StatusText, TextArea } from "@/components/ui";
import {
  computeLineDiff,
  mapSavedVariants,
  noteText,
  type DraftResult,
  type PostLength,
  type VariantItem,
} from "./helpers";
import { parseLint, platformLabel, reasonsOrError, type LintState } from "@/lib/client/parsers";

const LENGTH_OPTIONS: Array<{ value: PostLength; label: string }> = [
  { value: "short", label: "Short" },
  { value: "medium", label: "Standard (Medium)" },
  { value: "long", label: "Long" },
];
const RATING_OPTIONS = ["Heavy rewrite", "Major edits", "Light edits", "Minor tweak", "Ready as-is"].map((t, i) => ({ value: i + 1, label: `${i + 1} — ${t}` }));
const TONE = {
  ok: "border-success-border bg-success-bg text-success-text",
  warn: "border-warning-border bg-warning-bg text-warning-text",
  bad: "border-danger-border bg-danger-bg text-danger-text",
};
const CAP = "text-xs font-medium uppercase text-muted";
const MUTED_PILL = "rounded-full border border-border bg-background px-2.5 py-0.5 text-xs";
const str = (v: unknown, fallback: string) => (typeof v === "string" ? v : fallback);
const errMsg = (data: Json) => errorText(data, "Something went wrong.");

type Busy = "variants" | "select-variant" | "length" | "humanise" | "lint" | "pick" | "export";
type ResultCardProps = { r: DraftResult; date: string; usedTopic: string; picked: string; defaultLength: PostLength };

function Bullets({ items, className, id }: { items: string[]; className: string; id?: string }) {
  if (items.length === 0) return null;
  return (
    <ul id={id} className={className}>
      {items.map((t, i) => (
        <li key={i}>{t}</li>
      ))}
    </ul>
  );
}

export default function ResultCard({ r, date, usedTopic, picked, defaultLength }: ResultCardProps) {
  const initialVariants = Array.isArray(r.variants) ? r.variants : [];
  const initialVariantCount = typeof r.variants === "number" ? r.variants : initialVariants.length;
  const name = platformLabel(r.platform);

  const [currentBody, setCurrentBody] = useState(r.body);
  const [savedBody, setSavedBody] = useState(r.body);
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [activeLength, setActiveLength] = useState<PostLength>(r.length ?? defaultLength);
  const [selectedLength, setSelectedLength] = useState<PostLength>(r.length ?? defaultLength);
  const [lengthNote, setLengthNote] = useState("");
  const [lint, setLint] = useState<LintState>({ hard: r.hard, soft: r.soft, passed: r.passed });
  const [variants, setVariants] = useState<VariantItem[]>(initialVariants);
  const [selectedVariantIndex, setSelectedVariantIndex] = useState<number | null>(
    r.selected_variant_index ?? initialVariants[0]?.variant_index ?? null,
  );
  const [variantNote, setVariantNote] = useState(
    initialVariants.length === 0 && initialVariantCount > 0
      ? `${initialVariantCount} variant(s) were saved with this draft. Click "Generate variants" to view and compare options side by side.`
      : "",
  );
  const [diff, setDiff] = useState(r.rawBody ? { before: r.rawBody, after: r.body, changes: [] as string[] } : null);
  const [humaniseNote, setHumaniseNote] = useState("");
  const [showDiff, setShowDiff] = useState(Boolean(r.rawBody));
  const [reviewRequired, setReviewRequired] = useState(Boolean(r.review_required));
  const [reviewed, setReviewed] = useState(r.status === "reviewed");
  const [exported, setExported] = useState(r.status === "exported");
  const [exportPath, setExportPath] = useState<string | null>(null);
  const [editRating, setEditRating] = useState<number | null>(typeof r.edit_rating === "number" ? r.edit_rating : null);
  const { busy, error: cardError, status: cardStatus, setError: setCardError, setStatus: setCardStatus, run } = useAction<Busy>();
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(copiedTimer.current), []);

  useMountLoad(
    async (cancelled) => {
      if (initialVariants.length > 0 || initialVariantCount === 0 || !date || r.path === "") return;
      const { ok, data } = await apiJson<{ variants?: Parameters<typeof mapSavedVariants>[0] }>(
        `/api/pick?date=${encodeURIComponent(date)}&platform=${encodeURIComponent(r.platform)}`,
      );
      if (!ok || cancelled() || !Array.isArray(data.variants) || data.variants.length === 0) return;
      setVariants(mapSavedVariants(data.variants));
      const sel = data.variants.find((v) => v.selected);
      if (sel) setSelectedVariantIndex(sel.variant_index);
      setVariantNote("");
    },
    [date, initialVariantCount, initialVariants.length, r.path, r.platform],
  );

  const applyLint = (value: unknown) => {
    const next = parseLint(value);
    if (next) setLint(next);
  };

  async function handleCopy() {
    if (!currentBody) return;
    try {
      await navigator.clipboard.writeText(currentBody);
      setCopied(true);
      clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      setCardError("Could not copy to clipboard.");
    }
  }

  async function runLint(body: string, nextReviewRequired = reviewRequired, length = activeLength) {
    const res = await apiJson("/api/lint", { body: { platform: r.platform, body, length, reviewRequired: nextReviewRequired } });
    if (res.ok) applyLint(res.data);
    else setCardError(errMsg(res.data));
  }

  async function act(key: Busy, url: string, body: Json, opts: { method?: "PATCH"; before?: () => void; err?: (d: Json) => string } = {}) {
    const res = await run(key, () => {
      opts.before?.();
      return apiJson(url, { method: opts.method ?? "POST", body });
    });
    if (res && !res.ok) setCardError((opts.err ?? errMsg)(res.data));
    return res?.ok ? res.data : undefined;
  }

  const patchPick = (fields: Json) => act("pick", "/api/pick", { date, platform: r.platform, ...fields }, { method: "PATCH" });

  function bodySaved(body: string) {
    setSavedBody(body);
    setReviewed(false);
    setExported(false);
    setExportPath(null);
  }

  async function saveEdits(): Promise<boolean> {
    if (r.path === "" || currentBody === savedBody) return true;
    if (currentBody.trim() === "") {
      setCardError("The post text is empty. Add text before saving.");
      return false;
    }
    const data = await patchPick({ body: currentBody });
    if (!data) return false;
    bodySaved(currentBody);
    applyLint((data.data as { lint?: unknown } | undefined)?.lint);
    setCardStatus("Saved your edits. Review again before exporting.");
    return true;
  }

  async function handleToggleEditing() {
    if (!editing) return setEditing(true);
    if (await saveEdits()) setEditing(false);
  }

  async function handleRelint() {
    const done = await run("lint", async () => {
      await runLint(currentBody, reviewRequired);
      return true;
    });
    if (done) setCardStatus("Lint updated.");
  }

  async function handleGenerateVariants() {
    const body = { date, platform: r.platform, body: currentBody, topic: usedTopic, angle: picked, length: activeLength };
    const data = await act("variants", "/api/variants", body, { before: () => setVariantNote("") });
    if (!data) return;
    if (data.skipped === true) return setVariantNote(str(data.reason, "Variants are turned off (set to 1 in Settings)."));
    const list = Array.isArray(data.variants) ? (data.variants as VariantItem[]) : [];
    setVariants(list);
    setSelectedVariantIndex(null);
    if (list.length === 0) setVariantNote("No variants were returned.");
  }

  async function handleSelectVariant(v: VariantItem) {
    const body = { date, platform: r.platform, selected_variant_index: v.variant_index };
    const data = await act("select-variant", "/api/pick", body, { method: "PATCH" });
    if (!data) return;
    setSelectedVariantIndex(v.variant_index);
    setCurrentBody(str(data.body, v.body));
    bodySaved(str(data.body, v.body));
    applyLint(data.lint ?? (data.data as { lint?: unknown } | undefined)?.lint ?? v.lint);
    setCardStatus(`Selected variant ${v.variant_index}.`);
  }

  async function handleRegenerateLength() {
    const body = { date, platform: r.platform, length: selectedLength, topic: usedTopic, angle: picked };
    const data = await act("length", "/api/length", body, { before: () => setLengthNote("") });
    if (!data) return;
    const nextLength = (data.length as PostLength | undefined) ?? selectedLength;
    const nextBody = str(data.body, currentBody);
    setActiveLength(nextLength);
    setCurrentBody(nextBody);
    bodySaved(nextBody);
    if (data.lint) applyLint(data.lint);
    else await runLint(nextBody, reviewRequired, nextLength);
    if (typeof data.previousPath === "string" && data.previousPath !== "") {
      setLengthNote(`Previous version kept at content/${data.previousPath}.`);
    }
    setCardStatus(`Regenerated at ${nextLength} length.`);
  }

  async function handleHumanise() {
    const previousText = currentBody;
    await run("humanise", async () => {
      setHumaniseNote("");
      const { ok, data } = await apiJson("/api/humanise", { body: { text: previousText, date, platform: r.platform } });
      if (!ok) return setCardError(errMsg(data));
      if (data.skipped === true) return setHumaniseNote(str(data.reason, "Humanise pass is turned off in Settings."));
      if (data.keptNumbers === false) {
        return setHumaniseNote("Humanise rewrite changed a number in the post, so the original draft was kept.");
      }
      const rewrite = str(data.rewrite, "");
      if (!rewrite) return setHumaniseNote("No rewrite was returned.");
      const changes = Array.isArray(data.changes) ? data.changes.filter((c): c is string => typeof c === "string") : [];
      setDiff({ before: previousText, after: rewrite, changes });
      setCurrentBody(rewrite);
      bodySaved(rewrite);
      setShowDiff(true);
      if (data.lint) applyLint(data.lint);
      else await runLint(rewrite, reviewRequired);
      setCardStatus("Humanise pass applied.");
    });
  }

  async function handleReviewRequiredChange(nextRequired: boolean) {
    const prevRequired = reviewRequired;
    const prevReviewed = reviewed;
    await run("pick", async () => {
      const nextReviewed = nextRequired ? reviewed : false;
      const status = nextRequired && nextReviewed ? "reviewed" : "draft";
      setReviewRequired(nextRequired);
      setReviewed(nextReviewed);
      const { ok, data } = await apiJson("/api/pick", {
        method: "PATCH",
        body: { date, platform: r.platform, review_required: nextRequired, status },
      });
      if (!ok) {
        setReviewRequired(prevRequired);
        setReviewed(prevReviewed);
        return setCardError(errMsg(data));
      }
      setExported(false);
      setExportPath(null);
      await runLint(currentBody, nextRequired);
      setCardStatus(nextRequired ? "Marked as requiring review." : "Review requirement cleared.");
    });
  }

  async function handleReviewedChange(nextReviewed: boolean) {
    const prevReviewed = reviewed;
    const body = { date, platform: r.platform, review_required: reviewRequired, status: nextReviewed ? "reviewed" : "draft" };
    const saved = await act("pick", "/api/pick", body, { method: "PATCH", before: () => setReviewed(nextReviewed) });
    if (!saved) return setReviewed(prevReviewed);
    setExported(false);
    setExportPath(null);
    setCardStatus(nextReviewed ? "Marked as reviewed." : "Marked as draft.");
  }

  async function handleExportPost() {
    if (!(await saveEdits())) return;
    const data = await act("export", "/api/export/post", { date, channel: r.platform }, { err: (d) => reasonsOrError(d, "Could not export the post.") });
    if (!data) return;
    const pathStr = typeof data.path === "string" ? `content/${data.path}` : "";
    setExported(true);
    setExportPath(pathStr || null);
    setCardStatus(pathStr ? `Exported to ${pathStr} (status: exported).` : "Exported (status: exported).");
  }

  async function handleEditRatingChange(nextRating: number) {
    if (!(await patchPick({ edit_rating: nextRating }))) return;
    setEditRating(nextRating);
    setCardStatus(`Saved edit rating (${nextRating}/5).`);
  }

  const diffLines = diff ? computeLineDiff(diff.before, diff.after) : [];
  const isBusy = busy !== "";
  const { hard, soft, passed } = lint;
  const hardListId = `lint-hard-${r.platform}`;

  return (
    <Card as="li" pad="p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-semibold text-foreground">{name}</h3>
          <span className={`${MUTED_PILL} text-muted`}>{activeLength}</span>
          {r.path !== "" && <span className={`${MUTED_PILL} tabular-nums text-muted`}>{currentBody.length} chars</span>}
          {reviewRequired && (
            <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${reviewed ? TONE.ok : TONE.warn}`}>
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
          <p className={`rounded-full border px-2.5 py-0.5 text-xs ${passed ? TONE.ok : TONE.bad}`}>
            Check result:{" "}
            <strong className={passed ? "text-success-text" : "text-danger-text"}>{passed ? "Passed" : "Needs a fix"}</strong>
          </p>
        )}
      </div>

      {r.path === "" ? (
        <p className="mt-2 text-sm text-danger-text">This draft could not be made.</p>
      ) : (
        <>
          <Bullets id={hardListId} items={hard.map((i) => i.message)} className="mt-3 list-disc space-y-1 pl-5 text-sm text-danger-text" />
          <Bullets items={soft.map((i) => i.message)} className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted" />
          <p className="mt-2 text-xs text-muted">Saved as content/{r.path}</p>
        </>
      )}

      <Bullets items={r.notes.map(noteText)} className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted" />

      {r.path !== "" && (
        <div className="mt-4 flex flex-col gap-4">
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-xs font-medium uppercase tracking-wide text-muted">Draft body</span>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" variant="link" onClick={handleCopy} disabled={!currentBody}>
                  {copied ? "Copied" : "Copy"}
                </Button>
                <Button type="button" variant="link-nofade" onClick={() => void handleToggleEditing()}>
                  {editing ? "Done editing" : "Edit text"}
                </Button>
              </div>
            </div>
            {editing ? (
              <TextArea
                look="area-mono"
                aria-label={`${name} draft body`}
                value={currentBody}
                onChange={(e) => setCurrentBody(e.target.value)}
                rows={8}
              />
            ) : (
              currentBody !== "" && (
                <pre className="whitespace-pre-wrap break-words rounded-lg border border-border bg-background p-3.5 text-sm text-foreground">
                  {currentBody}
                </pre>
              )
            )}
          </div>

          <div className="flex flex-wrap items-end gap-3 border-t border-border pt-4">
            <Button type="button" variant="secondary-36" onClick={handleHumanise} disabled={isBusy}>
              {busy === "humanise" ? "Humanising..." : "Humanise"}
            </Button>
            <Button type="button" variant="secondary-36" onClick={handleRelint} disabled={isBusy}>
              {busy === "lint" ? "Linting..." : "Re-lint"}
            </Button>
            <Button type="button" variant="secondary-36" onClick={handleGenerateVariants} disabled={isBusy}>
              {busy === "variants" ? "Generating variants..." : "Generate variants"}
            </Button>

            <div className="flex flex-wrap items-end gap-2">
              <div>
                <Field id={`len-${r.platform}`} label="Length" look="block-mb">
                  <Select
                    look="select-sm"
                    id={`len-${r.platform}`}
                    value={selectedLength}
                    onChange={(e) => setSelectedLength(e.target.value as PostLength)}
                    disabled={isBusy}
                  >
                    {LENGTH_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <Button type="button" variant="secondary-36" onClick={handleRegenerateLength} disabled={isBusy}>
                {busy === "length" ? "Regenerating..." : "Regenerate at length"}
              </Button>
            </div>

            {diff && (
              <Button type="button" variant="secondary-36" onClick={() => setShowDiff((v) => !v)}>
                {showDiff ? "Hide diff" : "Show before/after diff"}
              </Button>
            )}
            <Button
              type="button"
              variant="primary-36"
              onClick={handleExportPost}
              disabled={isBusy || !date || hard.length > 0}
              aria-describedby={hard.length > 0 ? hardListId : undefined}
            >
              {busy === "export" ? "Exporting..." : "Export Post"}
            </Button>
          </div>

          <Alert mode="bare" pad="p-2.5">
            {cardError}
          </Alert>
          <Alert mode="bare" role="status" tone="warning" pad="p-2.5">
            {humaniseNote}
          </Alert>
          {lengthNote && <StatusText size="xs">{lengthNote}</StatusText>}
          <Alert mode="bare" role="status" tone="neutral" pad="p-2.5">
            {variantNote}
          </Alert>
          {cardStatus && (
            <StatusText size="xs" ink="success">
              {cardStatus}
            </StatusText>
          )}
          {exportPath && (
            <p className="text-xs text-muted">
              Exported file: <code className="text-foreground">{exportPath}</code>
            </p>
          )}

          {showDiff && diff && (
            <div className="rounded-lg border border-border bg-background p-3.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-medium text-foreground">Humanise before vs after</h4>
              </div>
              <div className="mt-2 grid grid-cols-1 gap-3 md:grid-cols-2">
                {(
                  [
                    ["Before", diff.before],
                    ["After", diff.after],
                  ] as const
                ).map(([label, text]) => (
                  <div key={label}>
                    <p className={CAP}>{label}</p>
                    <pre className="mt-1 whitespace-pre-wrap break-words rounded-lg border border-border bg-surface p-2.5 text-xs text-foreground">
                      {text}
                    </pre>
                  </div>
                ))}
              </div>
              {diffLines.length > 0 && (
                <div className="mt-3">
                  <p className={CAP}>Line diff</p>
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
              {diff.changes.length > 0 && (
                <div className="mt-3">
                  <p className={CAP}>Changes</p>
                  <Bullets items={diff.changes} className="mt-1 list-disc pl-5 text-xs text-muted" />
                </div>
              )}
            </div>
          )}

          {variants.length > 0 && (
            <div className="border-t border-border pt-4">
              <h4 className="text-sm font-medium text-foreground">Variants comparison</h4>
              <div className={`mt-2 grid grid-cols-1 gap-3 ${variants.length >= 3 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
                {variants.map((v) => {
                  const isSelected = selectedVariantIndex === v.variant_index;
                  const vHard = v.lint?.hard ?? [];
                  const vSoft = v.lint?.soft ?? [];
                  return (
                    <div
                      key={v.variant_index}
                      className={`flex flex-col justify-between rounded-lg border p-3.5 ${
                        isSelected ? "border-accent bg-accent-soft ring-1 ring-accent" : "border-border bg-background"
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold uppercase text-muted">Variant {v.variant_index}</span>
                          {isSelected && <span className="rounded bg-accent px-2 py-0.5 text-xs font-medium text-white">Selected</span>}
                        </div>
                        {v.hook && <p className="mt-1.5 text-xs font-medium text-foreground">Hook: {v.hook}</p>}
                        <pre className="mt-2 whitespace-pre-wrap break-words rounded border border-border bg-surface p-2.5 text-xs text-foreground">
                          {v.body}
                        </pre>
                        <div className="mt-2 text-xs">
                          <span className={vHard.length === 0 ? "text-success-text" : "text-danger-text"}>Hard issues: {vHard.length}</span>
                          <span className="text-muted">{" · "}</span>
                          <span className="text-muted">Soft warnings: {vSoft.length}</span>
                        </div>
                        <Bullets items={vHard.map((i) => i.message)} className="mt-1 list-disc pl-4 text-xs text-danger-text" />
                        <Bullets items={vSoft.map((i) => i.message)} className="mt-1 list-disc pl-4 text-xs text-muted" />
                      </div>
                      <Button
                        type="button"
                        variant="surface-36-xs-tight"
                        className="mt-3"
                        onClick={() => handleSelectVariant(v)}
                        disabled={isBusy || isSelected}
                      >
                        {isSelected ? "Selected" : "Select variant"}
                      </Button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-4">
              <Checkbox look="row" box="boxed" checked={reviewRequired} disabled={isBusy} onChange={(e) => handleReviewRequiredChange(e.target.checked)}>
                Review required (HR / Healthcare check)
              </Checkbox>
              {reviewRequired && (
                <Checkbox look="row" box="boxed" checked={reviewed} disabled={isBusy} onChange={(e) => handleReviewedChange(e.target.checked)}>
                  Mark as reviewed
                </Checkbox>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Field id={`rating-${r.platform}`} label="Edit rating" look="inline">
                <Select
                  look="select-sm"
                  id={`rating-${r.platform}`}
                  value={editRating === null ? "" : String(editRating)}
                  disabled={isBusy}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (Number.isInteger(val) && val >= 1 && val <= 5) void handleEditRatingChange(val);
                  }}
                >
                  <option value="" disabled>
                    Select 1–5
                  </option>
                  {RATING_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
