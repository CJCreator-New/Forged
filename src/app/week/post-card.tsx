"use client";

import { useState } from "react";
import { Alert, Button, Card, Checkbox, Field, StatusText, TextInput } from "@/components/ui";
import { apiJson, downloadBlob, errorText } from "@/lib/client/api";
import { useAction } from "@/lib/client/use-action";
import {
  editRatingToNumber,
  parseLintIssues,
  PLATFORM_LABELS,
  ratingToEditRating,
  reasonsOrError,
  type Channel,
  type PostStatus,
  type WeekPostEntry,
} from "./helpers";

const STATUS_BADGE_CLASS: Record<PostStatus, string> = {
  draft: "border border-border bg-background text-foreground",
  reviewed: "border border-accent/40 bg-accent-soft text-accent-text",
  rendered: "border border-accent/40 bg-accent-soft text-accent-text",
  exported: "border border-success-border bg-success-bg text-success-text",
};

const RATING_LABELS = ["Heavy rewrite", "Major edits", "Light edits", "Minor tweak", "Ready as-is"];
const PILL = "rounded-full border border-border bg-background px-2 py-0.5 text-xs text-muted";
const NET = "Could not reach the app.";
const plural = (n: number) => (n > 1 ? "s" : "");

type PostCardProps = {
  week: string;
  date: string;
  channel: Channel;
  post: WeekPostEntry | null;
  onPostUpdated: (date: string, channel: Channel, updated: WeekPostEntry) => void;
  onRefreshWeek: () => Promise<void>;
  onRatingSaved?: () => void;
};

function readStatus(data: Record<string, unknown>): PostStatus {
  const s = data.status;
  return s === "reviewed" || s === "rendered" || s === "exported" ? s : "draft";
}

export default function WeekPostCard({ week, date, channel, post, onPostUpdated, onRefreshWeek, onRatingSaved }: PostCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [feedback, setFeedback] = useState("");
  // Optimistic review_required value while its PATCH is in flight; null means "show the saved value".
  const [pendingReview, setPendingReview] = useState<boolean | null>(null);
  const { busy, error, status: note, setError, setStatus: setNote, run } = useAction<"patch" | "regen" | "export">();

  if (!post) {
    return (
      <div className="flex flex-col justify-between rounded-xl border border-dashed border-border bg-background/60 p-3.5 text-sm text-muted">
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium text-foreground">{PLATFORM_LABELS[channel]}</span>
          <span className="rounded-full border border-border bg-surface px-2 py-0.5 text-xs text-muted">empty</span>
        </div>
        <p className="mt-3 text-xs text-muted">No post generated for this slot yet.</p>
      </div>
    );
  }
  const cur = post;

  const status = readStatus(cur.data);
  const lint = (cur.data.lint && typeof cur.data.lint === "object" ? cur.data.lint : {}) as { hard?: unknown; soft?: unknown };
  const hardFails = parseLintIssues(lint.hard);
  const softWarnings = parseLintIssues(lint.soft);
  const body = cur.body.trim();
  const isLong = body.length > 220;
  const previewText = expanded || !isLong ? body : `${body.slice(0, 220)}...`;
  const locked = busy !== "";
  const reviewChecked = pendingReview ?? cur.data.review_required === true;
  const lintId = `lint-hard-${date}-${channel}`;

  const send = (key: "patch" | "regen" | "export", url: string, method: "POST" | "PATCH", extra: Record<string, unknown>) =>
    run(key, () => apiJson(url, { method, body: { week, date, channel, ...extra }, networkError: NET }));

  /** Resolves "saved" when the server returned the updated post, "ok" on success without one, false otherwise. */
  async function patchPost(patch: Record<string, unknown>, successMsg: string): Promise<"saved" | "ok" | false> {
    const r = await send("patch", "/api/week", "PATCH", patch);
    if (!r) return false;
    if (!r.ok) {
      setError(errorText(r.data, "Could not update post."));
      return false;
    }
    const updated = r.data.post as { path?: string; data?: Record<string, unknown>; body?: string } | undefined;
    let saved = false;
    if (updated && updated.data && typeof updated.body === "string") {
      onPostUpdated(date, channel, { platform: channel, path: updated.path ?? cur.path, data: updated.data, body: updated.body });
      saved = true;
    }
    if ("edit_rating" in patch) onRatingSaved?.();
    setNote(successMsg);
    return saved ? "saved" : "ok";
  }

  /** Flips the box at once; the saved value takes over when the PATCH settles, so a failure rolls it back. */
  async function handleReviewRequired(next: boolean) {
    if (locked) return;
    setPendingReview(next);
    const result = await patchPost({ review_required: next }, next ? "Review required." : "Review optional.");
    if (result === "ok") onPostUpdated(date, channel, { ...cur, data: { ...cur.data, review_required: next } });
    setPendingReview(null);
  }

  async function handleRegenerate() {
    const r = await send("regen", "/api/week/regenerate", "POST", feedback.trim() ? { feedback: feedback.trim() } : {});
    if (!r) return;
    if (!r.ok) return setError(errorText(r.data, "Could not regenerate post."));
    await onRefreshWeek();
    setFeedback("");
    setShowFeedback(false);
    setNote("Post regenerated.");
  }

  async function handleExport() {
    const r = await send("export", "/api/export/post", "POST", { scope: "week" });
    if (!r) return;
    const data = r.data;
    if (!r.ok) return setError(reasonsOrError(data, "Export blocked."));
    if (typeof data.markdown === "string") {
      downloadBlob(new Blob([data.markdown], { type: "text/markdown;charset=utf-8" }), `${date}-${channel}.md`);
    }
    const nextData = data.data && typeof data.data === "object" ? (data.data as Record<string, unknown>) : { ...cur.data, status: "exported" };
    onPostUpdated(date, channel, { ...cur, data: nextData });
    setNote("Exported as markdown.");
  }

  return (
    <Card pad="p-3.5" className="flex flex-col justify-between gap-3" append="text-foreground">
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-semibold text-foreground">{PLATFORM_LABELS[channel]}</span>
            <span className={PILL}>{cur.data.format === "carousel" ? "carousel" : "text"}</span>
            <span className={PILL}>{typeof cur.data.length === "string" ? cur.data.length : "medium"}</span>
          </div>
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_BADGE_CLASS[status]}`}>{status}</span>
        </div>

        <div className="whitespace-pre-wrap rounded-lg border border-border bg-background p-2.5 text-xs leading-relaxed text-foreground">
          {previewText || <span className="text-muted">(Empty body)</span>}
        </div>
        {isLong && (
          <Button type="button" variant="link-accent" onClick={() => setExpanded((v) => !v)}>
            {expanded ? "Show less" : "Show full post"}
          </Button>
        )}

        <div className="flex flex-col gap-1 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-muted">Lint:</span>
            {hardFails.length === 0 ? (
              <span className="font-medium text-success-text">
                Passed{softWarnings.length > 0 ? ` (${softWarnings.length} warning${plural(softWarnings.length)})` : ""}
              </span>
            ) : (
              <span id={`${lintId}-summary`} className="font-medium text-danger-text">
                {hardFails.length} hard fail{plural(hardFails.length)}
              </span>
            )}
          </div>
          {([[hardFails, "text-danger-text"], [softWarnings, "text-warning-text"]] as const).map(
            ([items, ink]) =>
              items.length > 0 && (
                <ul key={ink} id={items === hardFails ? `${lintId}-list` : undefined} className={`list-disc pl-4 ${ink}`}>
                  {items.map((msg) => (
                    <li key={msg}>{msg}</li>
                  ))}
                </ul>
              ),
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2.5 border-t border-border pt-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Checkbox
            look="compact"
            box="boxed-focus"
            spanText
            checked={reviewChecked}
            disabled={locked}
            onChange={(e) => void handleReviewRequired(e.target.checked)}
          >
            review_required
          </Checkbox>
          {status === "draft" && (
            <Button type="button" variant="secondary-32-xs" disabled={locked} onClick={() => void patchPost({ status: "reviewed" }, "Marked reviewed.")}>
              Mark reviewed
            </Button>
          )}
        </div>

        <label className="flex items-center justify-between gap-2 text-muted">
          <span>edit_rating</span>
          <select
            value={editRatingToNumber(cur.data.edit_rating)}
            disabled={locked}
            onChange={(e) => {
              const num = Number(e.target.value);
              if (!e.target.value) void patchPost({ edit_rating: null }, "Cleared rating.");
              else void patchPost({ edit_rating: ratingToEditRating(num) }, `Saved rating (${num}/5).`);
            }}
            className="min-h-[34px] rounded-md border border-border-strong bg-background px-2 py-1 text-xs text-foreground focus:border-focus-ring focus:outline-none focus:ring-2 focus:ring-focus-ring/40"
          >
            <option value="">Rate 1–5...</option>
            {RATING_LABELS.map((label, i) => (
              <option key={i} value={i + 1}>
                {`${i + 1} — ${label}`}
              </option>
            ))}
          </select>
        </label>

        {showFeedback && (
          <Field id={`regen-note-${date}-${channel}`} label="Optional regeneration note" look="sr-only" wrap="flex flex-col gap-1.5">
            <TextInput
              look="field-xs"
              id={`regen-note-${date}-${channel}`}
              type="text"
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="Optional regeneration note..."
              maxLength={300}
            />
          </Field>
        )}

        <div className="flex flex-wrap items-center gap-1.5">
          <Button type="button" variant="secondary-34-xs" disabled={locked} onClick={() => void handleRegenerate()}>
            {busy === "regen" ? "Regenerating..." : "Regenerate"}
          </Button>
          <Button type="button" variant="secondary-34-xs-muted" disabled={locked} onClick={() => setShowFeedback((v) => !v)} title="Add regeneration feedback">
            {showFeedback ? "Hide note" : "+ Note"}
          </Button>
          <Button
            type="button"
            variant="primary-34-xs"
            className="ml-auto"
            disabled={locked || hardFails.length > 0}
            aria-describedby={hardFails.length > 0 ? `${lintId}-summary ${lintId}-list` : undefined}
            onClick={() => void handleExport()}
          >
            {busy === "export" ? "Exporting..." : "Export"}
          </Button>
        </div>

        <Alert mode="bare" pad="p-2" size="xs" radius="md">
          {error}
        </Alert>
        {note && !error && (
          <StatusText ink="success" size="xs">
            {note}
          </StatusText>
        )}
      </div>
    </Card>
  );
}
