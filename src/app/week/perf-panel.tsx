"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Alert, Button, Card, Select, StatusText, TextInput } from "@/components/ui";
import { apiJson, errorText } from "@/lib/client/api";
import { useAction, useMountLoad } from "@/lib/client/use-action";
import {
  buildPerfPostPayload,
  CHANNELS,
  normalizePerfResponse,
  PLATFORM_LABELS,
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

const NET = "Could not reach /api/perf.";
const WIDE = " sm:col-span-2 md:col-span-3";
const EMPTY_METRICS = { reach: "", likes: "", comments: "", shares: "", followers: "" };
type Metric = keyof typeof EMPTY_METRICS;
const METRICS: Array<[Metric, string, string]> = [
  ["reach", "Reach", "e.g. 1200"],
  ["likes", "Likes", "0"],
  ["comments", "Comments", "0"],
  ["shares", "Shares", "0"],
  ["followers", "Followers", "e.g. 540"],
];

function F({ label, wide = "", children }: { label: string; wide?: string; children: ReactNode }) {
  return (
    <label className={`flex flex-col gap-1 text-xs font-medium text-muted${wide}`}>
      <span>{label}</span>
      {children}
    </label>
  );
}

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
  const [metrics, setMetrics] = useState(EMPTY_METRICS);
  const [showForm, setShowForm] = useState(false);
  const { busy, error, status, setError, setStatus, run } = useAction<"save" | "reset">();

  async function loadPerf(isCancelled: () => boolean = () => false) {
    const r = await apiJson<unknown>("/api/perf?sync=true");
    if (isCancelled()) return;
    const normalized = r.ok ? normalizePerfResponse(r.data) : null;
    if (normalized) {
      setPerf(normalized);
      setUnavailable(false);
    } else setUnavailable(true);
    setLoading(false);
  }

  useMountLoad(loadPerf, [syncTrigger]);

  async function handleLogMetrics(e: React.FormEvent) {
    e.preventDefault();
    const selected = postOptions.find((p) => p.id === selectedPostId);
    const { reach, followers } = metrics;
    const payload = buildPerfPostPayload(
      selected
        ? { postId: selected.id, date: selected.date, platform: selected.platform, topic: selected.topic, format: selected.format, reach, followers }
        : { date: manualDate, platform: manualPlatform, topic: manualTopic, format: manualFormat, reach, followers },
    );
    const r = await run("save", () => apiJson("/api/perf", { method: "POST", body: payload, networkError: NET }));
    if (!r) return;
    if (!r.ok) return setError(errorText(r.data, "Could not save performance metrics."));
    await loadPerf();
    setMetrics(EMPTY_METRICS);
    setStatus("Metrics logged.");
  }

  async function handleReset() {
    const r = await run("reset", () => apiJson("/api/perf", { method: "DELETE", networkError: NET }));
    if (!r) return;
    if (!r.ok) return setError(errorText(r.data, "Could not reset performance log."));
    await loadPerf();
    setStatus("Performance log reset.");
  }

  const loggedCount = perf?.loggedCount ?? 0;
  const threshold = perf?.threshold ?? 20;
  const active = perf?.active ?? false;
  const remaining = Math.max(0, threshold - loggedCount);
  const pct = Math.min(100, Math.round((loggedCount / Math.max(1, threshold)) * 100));

  return (
    <Card as="section" aria-labelledby="perf-heading" pad="p-5" append="text-foreground">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="perf-heading" className="text-lg font-semibold text-foreground">
              Performance loop
            </h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                active ? "border border-success-border bg-success-bg text-success-text" : "border border-border bg-background text-muted"
              }`}
            >
              {loggedCount} / {threshold} posts logged
            </span>
            {active && <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium text-white">Ranking active</span>}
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
          <Button type="button" variant="secondary-36-xs" onClick={() => setShowForm((v) => !v)} disabled={unavailable}>
            {showForm ? "Hide metrics form" : "Log metrics"}
          </Button>
          <Button
            type="button"
            variant="secondary-36-xs-muted"
            onClick={() => void handleReset()}
            disabled={unavailable || busy !== "" || loggedCount === 0}
          >
            {busy === "reset" ? "Resetting..." : "Reset Log"}
          </Button>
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
        <div className={`h-full transition-all ${active ? "bg-success-text" : "bg-accent"}`} style={{ width: `${pct}%` }} />
      </div>

      {active && perf && (
        <div className="mt-4 rounded-xl border border-border bg-background p-3.5">
          <h3 className="text-sm font-semibold text-foreground">Ranked angle insights</h3>
          {perf.ranked.length === 0 ? (
            <p className="mt-1 text-xs text-muted">No topic + format pair has at least 3 logged posts yet.</p>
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
                    <div className="font-medium text-success-text">{Math.round(item.avgReach).toLocaleString()} avg reach</div>
                    <div className="text-xs text-muted">{item.count} posts</div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleLogMetrics} className="mt-4 flex flex-col gap-3 border-t border-border pt-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
            <F label="Post (optional)" wide={WIDE}>
              <Select look="field-tight" value={selectedPostId} onChange={(e) => setSelectedPostId(e.target.value)}>
                <option value="">General / manual entry</option>
                {postOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </F>

            {selectedPostId === "" && (
              <>
                <F label="Date">
                  <TextInput look="field-tight" type="date" value={manualDate} onChange={(e) => setManualDate(e.target.value)} />
                </F>
                <F label="Platform">
                  <Select
                    look="field-tight"
                    value={manualPlatform}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (CHANNELS.includes(v as Channel)) setManualPlatform(v as Channel);
                    }}
                  >
                    {CHANNELS.map((ch) => (
                      <option key={ch} value={ch}>
                        {PLATFORM_LABELS[ch]}
                      </option>
                    ))}
                  </Select>
                </F>
                <F label="Format">
                  <Select
                    look="field-tight"
                    value={manualFormat}
                    onChange={(e) => setManualFormat(e.target.value === "carousel" ? "carousel" : "text")}
                  >
                    <option value="text">Text</option>
                    <option value="carousel">Carousel</option>
                  </Select>
                </F>
                <F label="Topic (for angle ranking)" wide={WIDE}>
                  <TextInput
                    look="field-tight"
                    type="text"
                    value={manualTopic}
                    onChange={(e) => setManualTopic(e.target.value)}
                    placeholder="e.g. AI Ops"
                  />
                </F>
              </>
            )}

            {METRICS.map(([key, label, placeholder]) => (
              <F key={key} label={label}>
                <TextInput
                  look="field-tight"
                  type="number"
                  min={0}
                  value={metrics[key]}
                  onChange={(e) => setMetrics((m) => ({ ...m, [key]: e.target.value }))}
                  placeholder={placeholder}
                />
              </F>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <Button type="submit" variant="primary-36-xs" disabled={busy !== ""}>
              {busy === "save" ? "Saving..." : "Save metrics"}
            </Button>
          </div>
        </form>
      )}

      <Alert mode="bare" pad="p-2.5" size="xs" className="mt-3">
        {error}
      </Alert>
      {status && !error && (
        <StatusText ink="success" size="xs" className="mt-3">
          {status}
        </StatusText>
      )}
    </Card>
  );
}
