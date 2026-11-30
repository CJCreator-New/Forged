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
  "min-h-[38px] rounded-lg border border-border-strong bg-background px-2.5 py-1.5 text-sm font-normal text-foreground placeholder:text-muted focus:border-focus-ring focus:outline-none focus:ring-2 focus:ring-focus-ring/40";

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
      className="rounded-xl border border-border bg-surface p-5 text-foreground"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="perf-heading" className="text-lg font-semibold text-foreground">
              Performance loop
            </h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                active
                  ? "border border-success-border bg-success-bg text-success-text"
                  : "border border-border bg-background text-muted"
              }`}
            >
              {loggedCount} / {threshold} posts logged
            </span>
            {active && (
              <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium text-white">
                Ranking active
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-muted">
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
            className="min-h-[36px] rounded-lg border border-border-strong bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"
          >
            {showForm ? "Hide metrics form" : "Log metrics"}
          </button>
          <button
            type="button"
            onClick={() => void handleReset()}
            disabled={unavailable || busy !== "" || loggedCount === 0}
            className="min-h-[36px] rounded-lg border border-border-strong bg-background px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-surface-elevated hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"
          >
            {busy === "reset" ? "Resetting..." : "Reset Log"}
          </button>
        </div>
      </div>

      <div
        role="progressbar"
        aria-label="Performance loop progress"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-3 h-2 w-full overflow-hidden rounded-full border border-border bg-background"
      >
        <div
          className={`h-full transition-all ${active ? "bg-success-text" : "bg-accent"}`}
          style={{ width: `${pct}%` }}
        />
      </div>

      {active && perf && (
        <div className="mt-4 rounded-xl border border-border bg-background p-3.5">
          <h3 className="text-sm font-semibold text-foreground">Ranked angle insights</h3>
          {perf.ranked.length === 0 ? (
            <p className="mt-1 text-xs text-muted">
              No topic + format pair has at least 3 logged posts yet.
            </p>
          ) : (
            <ol className="mt-2.5 flex flex-col gap-2">
              {perf.ranked.map((item, idx) => (
                <li
                  key={`${item.topic}-${item.format}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-semibold text-foreground">
                      #{idx + 1} {item.topic} ({item.format})
                    </span>
                    <p className="mt-0.5 text-muted">{item.reason}</p>
                  </div>
                  <div className="text-right text-foreground">
                    <div className="font-medium text-success-text">
                      {Math.round(item.avgReach).toLocaleString()} avg reach
                    </div>
                    <div className="text-xs text-muted">{item.count} posts</div>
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
          className="mt-4 flex flex-col gap-3 border-t border-border pt-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
            <label className="flex flex-col gap-1 text-xs font-medium text-muted sm:col-span-2 md:col-span-3">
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
                <label className="flex flex-col gap-1 text-xs font-medium text-muted">
                  <span>Date</span>
                  <input
                    type="date"
                    value={manualDate}
                    onChange={(e) => setManualDate(e.target.value)}
                    className={FIELD_CLASS}
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs font-medium text-muted">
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
                <label className="flex flex-col gap-1 text-xs font-medium text-muted">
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
                <label className="flex flex-col gap-1 text-xs font-medium text-muted sm:col-span-2 md:col-span-3">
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

            <label className="flex flex-col gap-1 text-xs font-medium text-muted">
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

            <label className="flex flex-col gap-1 text-xs font-medium text-muted">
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

            <label className="flex flex-col gap-1 text-xs font-medium text-muted">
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

            <label className="flex flex-col gap-1 text-xs font-medium text-muted">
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

            <label className="flex flex-col gap-1 text-xs font-medium text-muted">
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
              className="min-h-[36px] rounded-lg bg-accent px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"
            >
              {busy === "save" ? "Saving..." : "Save metrics"}
            </button>
          </div>
        </form>
      )}

      {error && (
        <p role="alert" className="mt-3 rounded-lg border border-danger-border bg-danger-bg p-2.5 text-xs text-danger-text">
          {error}
        </p>
      )}
      {status && !error && (
        <p role="status" className="mt-3 text-xs text-success-text">{status}</p>
      )}
    </section>
  );
}
