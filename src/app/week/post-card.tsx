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
  draft: "border border-[#334155] bg-[#1E293B] text-[#CBD5E1]",
  reviewed: "border border-[#6366F1]/40 bg-[#6366F1]/15 text-[#A5B4FC]",
  rendered: "border border-purple-500/40 bg-purple-500/15 text-purple-300",
  exported: "border border-[#10B981]/40 bg-[#10B981]/15 text-[#6EE7B7]",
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
      <div className="flex flex-col justify-between rounded-xl border border-dashed border-[#1E293B] bg-[#0B0F17]/60 p-3.5 text-sm text-[#94A3B8]">
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium text-[#E2E8F0]">{PLATFORM_LABELS[channel]}</span>
          <span className="rounded-full border border-[#1E293B] bg-[#131A26] px-2 py-0.5 text-xs text-[#94A3B8]">
            empty
          </span>
        </div>
        <p className="mt-3 text-xs text-[#64748B]">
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
    <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#1E293B] bg-[#131A26] p-3.5 text-[#E2E8F0]">
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-semibold text-[#E2E8F0]">
              {PLATFORM_LABELS[channel]}
            </span>
            <span className="rounded-full border border-[#1E293B] bg-[#0B0F17] px-2 py-0.5 text-[11px] text-[#94A3B8]">
              {format}
            </span>
            <span className="rounded-full border border-[#1E293B] bg-[#0B0F17] px-2 py-0.5 text-[11px] text-[#94A3B8]">
              {length}
            </span>
          </div>
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_BADGE_CLASS[status]}`}
          >
            {status}
          </span>
        </div>

        <div className="rounded-lg border border-[#1E293B] bg-[#0B0F17] p-2.5 text-xs leading-relaxed text-[#E2E8F0] whitespace-pre-wrap">
          {previewText || <span className="text-[#64748B]">(Empty body)</span>}
        </div>
        {isLong && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="self-start rounded text-xs font-medium text-[#818CF8] underline hover:text-[#A5B4FC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#818CF8]"
          >
            {expanded ? "Show less" : "Show full post"}
          </button>
        )}

        <div className="flex flex-col gap-1 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-[#94A3B8]">Lint:</span>
            {lintPassed ? (
              <span className="font-medium text-[#10B981]">
                Passed{softWarnings.length > 0 ? ` (${softWarnings.length} warning${softWarnings.length > 1 ? "s" : ""})` : ""}
              </span>
            ) : (
              <span className="font-medium text-red-400">
                {hardFails.length} hard fail{hardFails.length > 1 ? "s" : ""}
              </span>
            )}
          </div>
          {hardFails.length > 0 && (
            <ul className="list-disc pl-4 text-red-300">
              {hardFails.map((msg) => (
                <li key={msg}>{msg}</li>
              ))}
            </ul>
          )}
          {softWarnings.length > 0 && (
            <ul className="list-disc pl-4 text-amber-300">
              {softWarnings.map((msg) => (
                <li key={msg}>{msg}</li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2.5 border-t border-[#1E293B] pt-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex items-center gap-1.5 text-[#94A3B8]">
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
              className="h-3.5 w-3.5 rounded border-[#1E293B] bg-[#0B0F17] accent-[#6366F1] focus:ring-2 focus:ring-[#818CF8]"
            />
            <span>review_required</span>
          </label>

          {status === "draft" && (
            <button
              type="button"
              disabled={busy !== ""}
              onClick={() => void patchPost({ status: "reviewed" }, "Marked reviewed.")}
              className="rounded-md border border-[#1E293B] bg-[#0B0F17] px-2 py-0.5 text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-[#1E293B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#818CF8] disabled:opacity-50"
            >
              Mark reviewed
            </button>
          )}
        </div>

        <label className="flex items-center justify-between gap-2 text-[#94A3B8]">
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
            className="rounded-md border border-[#1E293B] bg-[#0B0F17] px-2 py-1 text-xs text-[#E2E8F0] focus:border-[#818CF8] focus:outline-none focus:ring-2 focus:ring-[#818CF8]/40"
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
              className="w-full rounded-md border border-[#1E293B] bg-[#0B0F17] px-2.5 py-1.5 text-xs text-[#E2E8F0] placeholder:text-[#64748B] focus:border-[#818CF8] focus:outline-none focus:ring-2 focus:ring-[#818CF8]/40"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={busy !== ""}
            onClick={() => void handleRegenerate()}
            className="rounded-md border border-[#1E293B] bg-[#0B0F17] px-2.5 py-1 text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-[#1E293B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#818CF8] disabled:opacity-50"
          >
            {busy === "regen" ? "Regenerating..." : "Regenerate"}
          </button>
          <button
            type="button"
            disabled={busy !== ""}
            onClick={() => setShowFeedback((v) => !v)}
            className="rounded-md border border-[#1E293B] bg-[#0B0F17] px-2 py-1 text-xs text-[#94A3B8] transition-colors hover:bg-[#1E293B] hover:text-[#E2E8F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#818CF8] disabled:opacity-50"
            title="Add regeneration feedback"
          >
            {showFeedback ? "Hide note" : "+ Note"}
          </button>
          <button
            type="button"
            disabled={busy !== ""}
            onClick={() => void handleExport()}
            className="ml-auto rounded-md bg-[#6366F1] px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-[#4F46E5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#818CF8] disabled:opacity-50"
          >
            {busy === "export" ? "Exporting..." : "Export"}
          </button>
        </div>

        {error && (
          <p className="rounded-md border border-red-500/40 bg-red-950/50 p-2 text-xs text-red-200">
            {error}
          </p>
        )}
        {note && !error && (
          <p className="text-xs text-[#6EE7B7]">{note}</p>
        )}
      </div>
    </div>
  );
}
