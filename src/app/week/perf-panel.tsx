"use client";

import { useCallback, useEffect, useState } from "react";
import {
  buildPerfPostPayload,
  CHANNELS,
  normalizePerfResponse,
  type Channel,
  type PerfState,
  type PostFormat,
} from "./helpers";

export type PerfPostOption = {
  id: string;
  date: string;
  label: string;
  platform: Channel;
  topic: string;
  format: PostFormat;
};

type PerfPanelProps = {
  postOptions: PerfPostOption[];
  syncTrigger?: number;
};

const FIELD_CLASS =
  "rounded-lg border border-[#1E293B] bg-[#0B0F17] px-2.5 py-1.5 text-sm font-normal text-[#E2E8F0] placeholder:text-[#64748B] focus:border-[#818CF8] focus:outline-none focus:ring-2 focus:ring-[#818CF8]/40";

export default function PerfPanel({ postOptions, syncTrigger = 0 }: PerfPanelProps) {
  const [perf, setPerf] = useState<PerfState | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [loading, setLoading] = useState(true);

  const [selectedPostId, setSelectedPostId] = useState("");
  const [manualDate, setManualDate] = useState("");

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setManualDate((prev) => prev || new Date().toISOString().slice(0, 10));
    });
    return () => cancelAnimationFrame(id);
  }, []);
  const [manualPlatform, setManualPlatform] = useState<Channel>("linkedin");
  const [manualTopic, setManualTopic] = useState("");
  const [manualFormat, setManualFormat] = useState<PostFormat>("text");
  const [reach, setReach] = useState("");
  const [likes, setLikes] = useState("");
  const [comments, setComments] = useState("");
  const [shares, setShares] = useState("");
  const [followers, setFollowers] = useState("");

  const [busy, setBusy] = useState<"" | "save" | "reset">("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [showForm, setShowForm] = useState(false);

  const loadPerf = useCallback(async () => {
    try {
      const res = await fetch("/api/perf?sync=true");
      if (!res.ok) {
        setUnavailable(true);
        return;
      }
      const raw = (await res.json().catch(() => null)) as unknown;
      const normalized = normalizePerfResponse(raw);
      if (!normalized) {
        setUnavailable(true);
        return;
      }
      setPerf(normalized);
      setUnavailable(false);
    } catch {
      setUnavailable(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/perf?sync=true");
        if (cancelled) return;
        if (!res.ok) {
          setUnavailable(true);
          return;
        }
        const raw = (await res.json().catch(() => null)) as unknown;
        if (cancelled) return;
        const normalized = normalizePerfResponse(raw);
        if (!normalized) {
          setUnavailable(true);
          return;
        }
        setPerf(normalized);
        setUnavailable(false);
      } catch {
        if (!cancelled) setUnavailable(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [syncTrigger]);

  async function handleLogMetrics(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError("");
    setStatus("");

    const selected = postOptions.find((p) => p.id === selectedPostId);
    const payload = buildPerfPostPayload(
      selected
        ? {
            postId: selected.id,
            date: selected.date,
            platform: selected.platform,
            topic: selected.topic,
            format: selected.format,
            reach,
            followers,
          }
        : {
            date: manualDate,
            platform: manualPlatform,
            topic: manualTopic,
            format: manualFormat,
            reach,
            followers,
          },
    );

    setBusy("save");
    try {
      const res = await fetch("/api/perf", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const raw = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      setBusy("");
      if (!res.ok) {
        setError(typeof raw.error === "string" ? raw.error : "Could not save performance metrics.");
        return;
      }
      await loadPerf();
      setReach("");
      setLikes("");
      setComments("");
      setShares("");
      setFollowers("");
      setStatus("Metrics logged.");
    } catch {
      setBusy("");
      setError("Could not reach /api/perf.");
    }
  }

  async function handleReset() {
    if (busy) return;
    setError("");
    setStatus("");
    setBusy("reset");
    try {
      const res = await fetch("/api/perf", { method: "DELETE" });
      const raw = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      setBusy("");
      if (!res.ok) {
        setError(typeof raw.error === "string" ? raw.error : "Could not reset performance log.");
        return;
      }
      await loadPerf();
      setStatus("Performance log reset.");
    } catch {
      setBusy("");
      setError("Could not reach /api/perf.");
    }
  }

  const loggedCount = perf?.loggedCount ?? 0;
  const threshold = perf?.threshold ?? 20;
  const active = perf?.active ?? false;
  const remaining = Math.max(0, threshold - loggedCount);
  const pct = Math.min(100, Math.round((loggedCount / Math.max(1, threshold)) * 100));

  return (
    <section
      aria-labelledby="perf-heading"
      className="rounded-xl border border-[#1E293B] bg-[#131A26] p-5 text-[#E2E8F0]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="perf-heading" className="text-lg font-semibold text-[#E2E8F0]">
              Performance loop
            </h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                active
                  ? "border border-[#10B981]/40 bg-[#10B981]/15 text-[#6EE7B7]"
                  : "border border-[#1E293B] bg-[#0B0F17] text-[#94A3B8]"
              }`}
            >
              {loggedCount} / {threshold} posts logged
            </span>
            {active && (
              <span className="rounded-full bg-[#6366F1] px-2.5 py-0.5 text-xs font-medium text-white">
                Ranking active
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-[#94A3B8]">
            {loading
              ? "Checking performance log..."
              : unavailable
                ? "Performance endpoint (/api/perf) is not available right now. Week planning still works normally."
                : !perf?.enabled
                  ? "Performance loop is turned off in Settings."
                  : active
                    ? "Angle ranking is active based on your logged reach and edit ratings."
                    : `${remaining} more logged post${remaining === 1 ? "" : "s"} needed before angle ranking turns on.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            disabled={unavailable}
            className="rounded-lg border border-[#1E293B] bg-[#0B0F17] px-3 py-1.5 text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-[#1E293B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#818CF8] disabled:opacity-50"
          >
            {showForm ? "Hide metrics form" : "Log metrics"}
          </button>
          <button
            type="button"
            onClick={() => void handleReset()}
            disabled={unavailable || busy !== "" || loggedCount === 0}
            className="rounded-lg border border-[#1E293B] bg-[#0B0F17] px-3 py-1.5 text-xs font-medium text-[#94A3B8] transition-colors hover:bg-[#1E293B] hover:text-[#E2E8F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#818CF8] disabled:opacity-50"
          >
            {busy === "reset" ? "Resetting..." : "Reset Log"}
          </button>
        </div>
      </div>

      <div className="mt-3 h-2 w-full overflow-hidden rounded-full border border-[#1E293B] bg-[#0B0F17]">
        <div
          className={`h-full transition-all ${active ? "bg-[#10B981]" : "bg-[#6366F1]"}`}
          style={{ width: `${pct}%` }}
        />
      </div>

      {active && perf && (
        <div className="mt-4 rounded-xl border border-[#1E293B] bg-[#0B0F17] p-3.5">
          <h3 className="text-sm font-semibold text-[#E2E8F0]">Ranked angle insights</h3>
          {perf.ranked.length === 0 ? (
            <p className="mt-1 text-xs text-[#94A3B8]">
              No topic + format pair has at least 3 logged posts yet.
            </p>
          ) : (
            <ol className="mt-2.5 flex flex-col gap-2">
              {perf.ranked.map((item, idx) => (
                <li
                  key={`${item.topic}-${item.format}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1E293B] bg-[#131A26] px-3 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-semibold text-[#E2E8F0]">
                      #{idx + 1} {item.topic} ({item.format})
                    </span>
                    <p className="mt-0.5 text-[#94A3B8]">{item.reason}</p>
                  </div>
                  <div className="text-right text-[#E2E8F0]">
                    <div className="font-medium text-[#10B981]">
                      {Math.round(item.avgReach).toLocaleString()} avg reach
                    </div>
                    <div className="text-[11px] text-[#94A3B8]">{item.count} posts</div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleLogMetrics}
          className="mt-4 flex flex-col gap-3 border-t border-[#1E293B] pt-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
            <label className="flex flex-col gap-1 text-xs font-medium text-[#94A3B8] sm:col-span-2 md:col-span-3">
              <span>Post (optional)</span>
              <select
                value={selectedPostId}
                onChange={(e) => setSelectedPostId(e.target.value)}
                className={FIELD_CLASS}
              >
                <option value="">General / manual entry</option>
                {postOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            {selectedPostId === "" && (
              <>
                <label className="flex flex-col gap-1 text-xs font-medium text-[#94A3B8]">
                  <span>Date</span>
                  <input
                    type="date"
                    value={manualDate}
                    onChange={(e) => setManualDate(e.target.value)}
                    className={FIELD_CLASS}
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs font-medium text-[#94A3B8]">
                  <span>Platform</span>
                  <select
                    value={manualPlatform}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (CHANNELS.includes(v as Channel)) setManualPlatform(v as Channel);
                    }}
                    className={FIELD_CLASS}
                  >
                    <option value="linkedin">LinkedIn</option>
                    <option value="instagram">Instagram</option>
                    <option value="facebook">Facebook</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-xs font-medium text-[#94A3B8]">
                  <span>Format</span>
                  <select
                    value={manualFormat}
                    onChange={(e) => setManualFormat(e.target.value === "carousel" ? "carousel" : "text")}
                    className={FIELD_CLASS}
                  >
                    <option value="text">Text</option>
                    <option value="carousel">Carousel</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-xs font-medium text-[#94A3B8] sm:col-span-2 md:col-span-3">
                  <span>Topic (for angle ranking)</span>
                  <input
                    type="text"
                    value={manualTopic}
                    onChange={(e) => setManualTopic(e.target.value)}
                    placeholder="e.g. AI Ops"
                    className={FIELD_CLASS}
                  />
                </label>
              </>
            )}

            <label className="flex flex-col gap-1 text-xs font-medium text-[#94A3B8]">
              <span>Reach</span>
              <input
                type="number"
                min={0}
                value={reach}
                onChange={(e) => setReach(e.target.value)}
                placeholder="e.g. 1200"
                className={FIELD_CLASS}
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-medium text-[#94A3B8]">
              <span>Likes</span>
              <input
                type="number"
                min={0}
                value={likes}
                onChange={(e) => setLikes(e.target.value)}
                placeholder="0"
                className={FIELD_CLASS}
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-medium text-[#94A3B8]">
              <span>Comments</span>
              <input
                type="number"
                min={0}
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                placeholder="0"
                className={FIELD_CLASS}
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-medium text-[#94A3B8]">
              <span>Shares</span>
              <input
                type="number"
                min={0}
                value={shares}
                onChange={(e) => setShares(e.target.value)}
                placeholder="0"
                className={FIELD_CLASS}
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-medium text-[#94A3B8]">
              <span>Followers</span>
              <input
                type="number"
                min={0}
                value={followers}
                onChange={(e) => setFollowers(e.target.value)}
                placeholder="e.g. 540"
                className={FIELD_CLASS}
              />
            </label>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={busy !== ""}
              className="rounded-lg bg-[#6366F1] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#4F46E5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#818CF8] disabled:opacity-50"
            >
              {busy === "save" ? "Saving..." : "Save metrics"}
            </button>
          </div>
        </form>
      )}

      {error && (
        <p className="mt-3 rounded-lg border border-red-500/40 bg-red-950/50 p-2.5 text-xs text-red-200">
          {error}
        </p>
      )}
      {status && !error && (
        <p className="mt-3 text-xs text-[#6EE7B7]">{status}</p>
      )}
    </section>
  );
}
