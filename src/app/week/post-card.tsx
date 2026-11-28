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
  draft: "border bg-neutral-50 text-neutral-700",
  reviewed: "border border-blue-200 bg-blue-50 text-blue-800",
  rendered: "border border-purple-200 bg-purple-50 text-purple-800",
  exported: "border border-green-200 bg-green-50 text-green-800",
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
      <div className="flex flex-col justify-between rounded-md border border-dashed bg-neutral-50/50 p-3 text-sm text-neutral-500">
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium text-neutral-700">{PLATFORM_LABELS[channel]}</span>
          <span className="rounded-full border bg-white px-2 py-0.5 text-xs text-neutral-500">
            empty
          </span>
        </div>
        <p className="mt-3 text-xs text-neutral-400">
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
    <div className="flex flex-col justify-between gap-3 rounded-md border bg-white p-3">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-semibold">{PLATFORM_LABELS[channel]}</span>
            <span className="rounded-full border bg-neutral-50 px-2 py-0.5 text-[11px] text-neutral-600">
              {format}
            </span>
            <span className="rounded-full border bg-neutral-50 px-2 py-0.5 text-[11px] text-neutral-600">
              {length}
            </span>
          </div>
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_BADGE_CLASS[status]}`}
          >
            {status}
          </span>
        </div>

        <div className="rounded border bg-neutral-50 p-2 text-xs leading-relaxed text-neutral-800 whitespace-pre-wrap">
          {previewText || <span className="text-neutral-400">(Empty body)</span>}
        </div>
        {isLong && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="self-start text-xs text-neutral-600 underline hover:text-neutral-900"
          >
            {expanded ? "Show less" : "Show full post"}
          </button>
        )}

        <div className="flex flex-col gap-1 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-neutral-500">Lint:</span>
            {lintPassed ? (
              <span className="font-medium text-green-700">
                Passed{softWarnings.length > 0 ? ` (${softWarnings.length} warning${softWarnings.length > 1 ? "s" : ""})` : ""}
              </span>
            ) : (
              <span className="font-medium text-red-700">
                {hardFails.length} hard fail{hardFails.length > 1 ? "s" : ""}
              </span>
            )}
          </div>
          {hardFails.length > 0 && (
            <ul className="list-disc pl-4 text-red-700">
              {hardFails.map((msg) => (
                <li key={msg}>{msg}</li>
              ))}
            </ul>
          )}
          {softWarnings.length > 0 && (
            <ul className="list-disc pl-4 text-amber-800">
              {softWarnings.map((msg) => (
                <li key={msg}>{msg}</li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2 border-t pt-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex items-center gap-1.5 text-neutral-700">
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
            />
            <span>review_required</span>
          </label>

          {status === "draft" && (
            <button
              type="button"
              disabled={busy !== ""}
              onClick={() => void patchPost({ status: "reviewed" }, "Marked reviewed.")}
              className="rounded border px-2 py-0.5 text-xs font-medium hover:bg-neutral-100 disabled:opacity-50"
            >
              Mark reviewed
            </button>
          )}
        </div>

        <label className="flex items-center justify-between gap-2 text-neutral-700">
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
            className="rounded border bg-white px-2 py-1 text-xs"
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
            <input
              type="text"
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="Optional regeneration note..."
              maxLength={300}
              className="w-full rounded border px-2 py-1 text-xs"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={busy !== ""}
            onClick={() => void handleRegenerate()}
            className="rounded border px-2.5 py-1 text-xs font-medium hover:bg-neutral-100 disabled:opacity-50"
          >
            {busy === "regen" ? "Regenerating..." : "Regenerate"}
          </button>
          <button
            type="button"
            disabled={busy !== ""}
            onClick={() => setShowFeedback((v) => !v)}
            className="rounded border px-2 py-1 text-xs text-neutral-600 hover:bg-neutral-100 disabled:opacity-50"
            title="Add regeneration feedback"
          >
            {showFeedback ? "Hide note" : "+ Note"}
          </button>
          <button
            type="button"
            disabled={busy !== ""}
            onClick={() => void handleExport()}
            className="ml-auto rounded bg-neutral-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
          >
            {busy === "export" ? "Exporting..." : "Export"}
          </button>
        </div>

        {error && (
          <p className="rounded border border-red-200 bg-red-50 p-1.5 text-xs text-red-800">
            {error}
          </p>
        )}
        {note && !error && (
          <p className="text-xs text-neutral-600">{note}</p>
        )}
      </div>
    </div>
  );
}
