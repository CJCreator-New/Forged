"use client";

import { useState } from "react";
import {
  editRatingToNumber,
  parseLintIssues,
  ratingToEditRating,
  type Channel,
  type PostStatus,
  type WeekPostEntry,
} from "./helpers";

const PLATFORM_LABELS: Record<Channel, string> = {
  linkedin: "LinkedIn",
  instagram: "Instagram",
  facebook: "Facebook",
};

const STATUS_BADGE_CLASS: Record<PostStatus, string> = {
  draft: "border border-border bg-background text-foreground",
  reviewed: "border border-accent/40 bg-accent-soft text-accent-text",
  rendered: "border border-accent/40 bg-accent-soft text-accent-text",
  exported: "border border-success-border bg-success-bg text-success-text",
};

const RATING_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 1, label: "1 — Heavy rewrite" },
  { value: 2, label: "2 — Major edits" },
  { value: 3, label: "3 — Light edits" },
  { value: 4, label: "4 — Minor tweak" },
  { value: 5, label: "5 — Ready as-is" },
];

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
  if (s === "draft" || s === "reviewed" || s === "rendered" || s === "exported") return s;
  return "draft";
}

function downloadMarkdown(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function WeekPostCard({
  week,
  date,
  channel,
  post,
  onPostUpdated,
  onRefreshWeek,
  onRatingSaved,
}: PostCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState<"" | "patch" | "regen" | "export">("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  if (!post) {
    return (
      <div className="flex flex-col justify-between rounded-xl border border-dashed border-border bg-background/60 p-3.5 text-sm text-muted">
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium text-foreground">{PLATFORM_LABELS[channel]}</span>
          <span className="rounded-full border border-border bg-surface px-2 py-0.5 text-xs text-muted">
            empty
          </span>
        </div>
        <p className="mt-3 text-xs text-muted">
          No post generated for this slot yet.
        </p>
      </div>
    );
  }

  const status = readStatus(post.data);
  const format = post.data.format === "carousel" ? "carousel" : "text";
  const length = typeof post.data.length === "string" ? post.data.length : "medium";
  const reviewRequired = post.data.review_required === true;
  const ratingValue = editRatingToNumber(post.data.edit_rating);

  const lintObj = (post.data.lint && typeof post.data.lint === "object"
    ? post.data.lint
    : {}) as { hard?: unknown; soft?: unknown };
  const hardFails = parseLintIssues(lintObj.hard);
  const softWarnings = parseLintIssues(lintObj.soft);
  const lintPassed = hardFails.length === 0;

  const trimmedBody = post.body.trim();
  const isLong = trimmedBody.length > 220;
  const previewText = expanded || !isLong ? trimmedBody : `${trimmedBody.slice(0, 220)}...`;

  async function patchPost(patch: Record<string, unknown>, successMsg: string) {
    if (busy) return;
    setError("");
    setNote("");
    setBusy("patch");
    try {
      const res = await fetch("/api/week", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ week, date, channel, ...patch }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      setBusy("");
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Could not update post.");
        return;
      }
      const updated = data.post as { path?: string; data?: Record<string, unknown>; body?: string } | undefined;
      if (updated && updated.data && typeof updated.body === "string") {
        onPostUpdated(date, channel, {
          platform: channel,
          path: updated.path ?? post!.path,
          data: updated.data,
          body: updated.body,
        });
      }
      if ("edit_rating" in patch) {
        onRatingSaved?.();
      }
      setNote(successMsg);
    } catch {
      setBusy("");
      setError("Could not reach the app.");
    }
  }

  async function handleRegenerate() {
    if (busy) return;
    setError("");
    setNote("");
    setBusy("regen");
    try {
      const res = await fetch("/api/week/regenerate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          week,
          date,
          channel,
          ...(feedback.trim() ? { feedback: feedback.trim() } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      setBusy("");
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Could not regenerate post.");
        return;
      }
      await onRefreshWeek();
      setFeedback("");
      setShowFeedback(false);
      setNote("Post regenerated.");
    } catch {
      setBusy("");
      setError("Could not reach the app.");
    }
  }

  async function handleExport() {
    if (busy) return;
    setError("");
    setNote("");
    setBusy("export");
    try {
      const res = await fetch("/api/export/post", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ week, date, channel, scope: "week" }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      setBusy("");
      if (!res.ok) {
        const reasons = Array.isArray(data.reasons)
          ? data.reasons.filter((r): r is string => typeof r === "string")
          : [];
        const msg =
          reasons.length > 0
            ? reasons.join(" ")
            : typeof data.error === "string"
              ? data.error
              : "Export blocked.";
        setError(msg);
        return;
      }

      if (typeof data.markdown === "string") {
        downloadMarkdown(`${date}-${channel}.md`, data.markdown);
      }

      const nextData =
        data.data && typeof data.data === "object"
          ? (data.data as Record<string, unknown>)
          : { ...post!.data, status: "exported" };

      onPostUpdated(date, channel, {
        ...post!,
        data: nextData,
      });
      setNote("Exported as markdown.");
    } catch {
      setBusy("");
      setError("Could not reach the app.");
    }
  }

  return (
    <div className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-surface p-3.5 text-foreground">
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-semibold text-foreground">
              {PLATFORM_LABELS[channel]}
            </span>
            <span className="rounded-full border border-border bg-background px-2 py-0.5 text-xs text-muted">
              {format}
            </span>
            <span className="rounded-full border border-border bg-background px-2 py-0.5 text-xs text-muted">
              {length}
            </span>
          </div>
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_BADGE_CLASS[status]}`}
          >
            {status}
          </span>
        </div>

        <div className="whitespace-pre-wrap rounded-lg border border-border bg-background p-2.5 text-xs leading-relaxed text-foreground">
          {previewText || <span className="text-muted">(Empty body)</span>}
        </div>
        {isLong && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex min-h-[32px] items-center self-start rounded px-2 py-1 text-xs font-medium text-accent-text underline hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          >
            {expanded ? "Show less" : "Show full post"}
          </button>
        )}

        <div className="flex flex-col gap-1 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-muted">Lint:</span>
            {lintPassed ? (
              <span className="font-medium text-success-text">
                Passed{softWarnings.length > 0 ? ` (${softWarnings.length} warning${softWarnings.length > 1 ? "s" : ""})` : ""}
              </span>
            ) : (
              <span className="font-medium text-danger-text">
                {hardFails.length} hard fail{hardFails.length > 1 ? "s" : ""}
              </span>
            )}
          </div>
          {hardFails.length > 0 && (
            <ul className="list-disc pl-4 text-danger-text">
              {hardFails.map((msg) => (
                <li key={msg}>{msg}</li>
              ))}
            </ul>
          )}
          {softWarnings.length > 0 && (
            <ul className="list-disc pl-4 text-warning-text">
              {softWarnings.map((msg) => (
                <li key={msg}>{msg}</li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2.5 border-t border-border pt-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 text-muted">
            <input
              type="checkbox"
              checked={reviewRequired}
              disabled={busy !== ""}
              onChange={(e) =>
                void patchPost(
                  { review_required: e.target.checked },
                  e.target.checked ? "Review required." : "Review optional.",
                )
              }
              className="h-4 w-4 rounded border-border-strong bg-background accent-accent focus:ring-2 focus:ring-focus-ring"
            />
            <span>review_required</span>
          </label>

          {status === "draft" && (
            <button
              type="button"
              disabled={busy !== ""}
              onClick={() => void patchPost({ status: "reviewed" }, "Marked reviewed.")}
              className="min-h-[32px] rounded-md border border-border-strong bg-background px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"
            >
              Mark reviewed
            </button>
          )}
        </div>

        <label className="flex items-center justify-between gap-2 text-muted">
          <span>edit_rating</span>
          <select
            value={ratingValue}
            disabled={busy !== ""}
            onChange={(e) => {
              const val = e.target.value;
              if (!val) {
                void patchPost({ edit_rating: null }, "Cleared rating.");
                return;
              }
              const num = Number(val);
              void patchPost(
                { edit_rating: ratingToEditRating(num) },
                `Saved rating (${num}/5).`,
              );
            }}
            className="min-h-[34px] rounded-md border border-border-strong bg-background px-2 py-1 text-xs text-foreground focus:border-focus-ring focus:outline-none focus:ring-2 focus:ring-focus-ring/40"
          >
            <option value="">Rate 1–5...</option>
            {RATING_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        {showFeedback && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`regen-note-${date}-${channel}`} className="sr-only">
              Optional regeneration note
            </label>
            <input
              id={`regen-note-${date}-${channel}`}
              type="text"
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="Optional regeneration note..."
              maxLength={300}
              className="min-h-[34px] w-full rounded-md border border-border-strong bg-background px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted focus:border-focus-ring focus:outline-none focus:ring-2 focus:ring-focus-ring/40"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={busy !== ""}
            onClick={() => void handleRegenerate()}
            className="min-h-[34px] rounded-md border border-border-strong bg-background px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"
          >
            {busy === "regen" ? "Regenerating..." : "Regenerate"}
          </button>
          <button
            type="button"
            disabled={busy !== ""}
            onClick={() => setShowFeedback((v) => !v)}
            className="min-h-[34px] rounded-md border border-border-strong bg-background px-2.5 py-1 text-xs text-muted transition-colors hover:bg-surface-elevated hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"
            title="Add regeneration feedback"
          >
            {showFeedback ? "Hide note" : "+ Note"}
          </button>
          <button
            type="button"
            disabled={busy !== ""}
            onClick={() => void handleExport()}
            className="ml-auto min-h-[34px] rounded-md bg-accent px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"
          >
            {busy === "export" ? "Exporting..." : "Export"}
          </button>
        </div>

        {error && (
          <p role="alert" className="rounded-md border border-danger-border bg-danger-bg p-2 text-xs text-danger-text">
            {error}
          </p>
        )}
        {note && !error && (
          <p role="status" className="text-xs text-success-text">{note}</p>
        )}
      </div>
    </div>
  );
}
