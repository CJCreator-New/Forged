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
    <section aria-labelledby="perf-heading" className="rounded-md border bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="perf-heading" className="text-base font-semibold">
              Performance loop
            </h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                active
                  ? "border border-green-200 bg-green-50 text-green-800"
                  : "border bg-neutral-50 text-neutral-700"
              }`}
            >
              {loggedCount} / {threshold} posts logged
            </span>
            {active && (
              <span className="rounded-full bg-neutral-900 px-2.5 py-0.5 text-xs font-medium text-white">
                Ranking active
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-neutral-600">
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
            className="rounded-md border px-3 py-1.5 text-xs font-medium hover:bg-neutral-100 disabled:opacity-50"
          >
            {showForm ? "Hide metrics form" : "Log metrics"}
          </button>
          <button
            type="button"
            onClick={() => void handleReset()}
            disabled={unavailable || busy !== "" || loggedCount === 0}
            className="rounded-md border px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-50"
          >
            {busy === "reset" ? "Resetting..." : "Reset Log"}
          </button>
        </div>
      </div>

      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-neutral-100">
        <div
          className="h-full bg-neutral-900 transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>

      {active && perf && (
        <div className="mt-4 rounded-md border bg-neutral-50 p-3">
          <h3 className="text-sm font-semibold">Ranked angle insights</h3>
          {perf.ranked.length === 0 ? (
            <p className="mt-1 text-xs text-neutral-600">
              No topic + format pair has at least 3 logged posts yet.
            </p>
          ) : (
            <ol className="mt-2 flex flex-col gap-2">
              {perf.ranked.map((item, idx) => (
                <li
                  key={`${item.topic}-${item.format}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border bg-white px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-semibold">
                      #{idx + 1} {item.topic} ({item.format})
                    </span>
                    <p className="mt-0.5 text-neutral-600">{item.reason}</p>
                  </div>
                  <div className="text-right text-neutral-700">
                    <div>{Math.round(item.avgReach).toLocaleString()} avg reach</div>
                    <div className="text-[11px] text-neutral-500">{item.count} posts</div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleLogMetrics} className="mt-4 flex flex-col gap-3 border-t pt-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
            <label className="flex flex-col gap-1 text-xs font-medium text-neutral-700 sm:col-span-2 md:col-span-3">
              <span>Post (optional)</span>
              <select
                value={selectedPostId}
                onChange={(e) => setSelectedPostId(e.target.value)}
                className="rounded-md border bg-white px-2.5 py-1.5 text-sm font-normal"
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
                <label className="flex flex-col gap-1 text-xs font-medium text-neutral-700">
                  <span>Date</span>
                  <input
                    type="date"
                    value={manualDate}
                    onChange={(e) => setManualDate(e.target.value)}
                    className="rounded-md border px-2.5 py-1.5 text-sm font-normal"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs font-medium text-neutral-700">
                  <span>Platform</span>
                  <select
                    value={manualPlatform}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (CHANNELS.includes(v as Channel)) setManualPlatform(v as Channel);
                    }}
                    className="rounded-md border bg-white px-2.5 py-1.5 text-sm font-normal"
                  >
                    <option value="linkedin">LinkedIn</option>
                    <option value="instagram">Instagram</option>
                    <option value="facebook">Facebook</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-xs font-medium text-neutral-700">
                  <span>Format</span>
                  <select
                    value={manualFormat}
                    onChange={(e) => setManualFormat(e.target.value === "carousel" ? "carousel" : "text")}
                    className="rounded-md border bg-white px-2.5 py-1.5 text-sm font-normal"
                  >
                    <option value="text">Text</option>
                    <option value="carousel">Carousel</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-xs font-medium text-neutral-700 sm:col-span-2 md:col-span-3">
                  <span>Topic (for angle ranking)</span>
                  <input
                    type="text"
                    value={manualTopic}
                    onChange={(e) => setManualTopic(e.target.value)}
                    placeholder="e.g. AI Ops"
                    className="rounded-md border px-2.5 py-1.5 text-sm font-normal"
                  />
                </label>
              </>
            )}

            <label className="flex flex-col gap-1 text-xs font-medium text-neutral-700">
              <span>Reach</span>
              <input
                type="number"
                min={0}
                value={reach}
                onChange={(e) => setReach(e.target.value)}
                placeholder="e.g. 1200"
                className="rounded-md border px-2.5 py-1.5 text-sm font-normal"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-medium text-neutral-700">
              <span>Likes</span>
              <input
                type="number"
                min={0}
                value={likes}
                onChange={(e) => setLikes(e.target.value)}
                placeholder="0"
                className="rounded-md border px-2.5 py-1.5 text-sm font-normal"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-medium text-neutral-700">
              <span>Comments</span>
              <input
                type="number"
                min={0}
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                placeholder="0"
                className="rounded-md border px-2.5 py-1.5 text-sm font-normal"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-medium text-neutral-700">
              <span>Shares</span>
              <input
                type="number"
                min={0}
                value={shares}
                onChange={(e) => setShares(e.target.value)}
                placeholder="0"
                className="rounded-md border px-2.5 py-1.5 text-sm font-normal"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-medium text-neutral-700">
              <span>Followers</span>
              <input
                type="number"
                min={0}
                value={followers}
                onChange={(e) => setFollowers(e.target.value)}
                placeholder="e.g. 540"
                className="rounded-md border px-2.5 py-1.5 text-sm font-normal"
              />
            </label>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={busy !== ""}
              className="rounded-md bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
            >
              {busy === "save" ? "Saving..." : "Save metrics"}
            </button>
          </div>
        </form>
      )}

      {error && (
        <p className="mt-3 rounded-md border border-red-300 bg-red-50 p-2.5 text-xs text-red-800">
          {error}
        </p>
      )}
      {status && !error && (
        <p className="mt-3 text-xs text-neutral-600">{status}</p>
      )}
    </section>
  );
}
