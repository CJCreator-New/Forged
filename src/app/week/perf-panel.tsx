"use client";

import Link from "next/link";
import { useState } from "react";
import { Alert, Badge, Button, Card, Dialog, EmptyState, SectionHeader, Skeleton, SkeletonText, buttonClass, tabPanelProps, useToast } from "@/components/ui";
import { apiJson, errorText } from "@/lib/client/api";
import { parsePerf, type PerfState, type RankedAngle } from "@/lib/client/parsers";
import { useAction, useMountLoad } from "@/lib/client/use-action";
import { plural } from "./helpers";
import { ManualReach } from "./manual-reach";
import { ReachTable } from "./reach-table";
import { UnreadableNotice } from "./unreadable-notice";
import type { PerfPostOption } from "./use-week";

type PerfPanelProps = {
  week: string;
  posts: readonly PerfPostOption[];
  syncTrigger: number;
};

const NET = "Could not reach /api/perf.";

function Insight({ item, rank }: { item: RankedAngle; rank: number }) {
  return (
    <Card as="li" pad="p-4" className="grid grid-cols-1 content-start gap-1">
      <p className="text-meta text-subtle">
        <span className="text-xl font-semibold text-foreground tabular-nums">{Math.round(item.avgReach).toLocaleString("en-US")}</span> avg reach
      </p>
      <p className="break-words text-sm font-semibold text-foreground">
        #{rank} {item.topic} <span className="font-normal text-muted">({item.format})</span>
      </p>
      <p className="break-words text-meta text-muted">{item.reason}</p>
      <p className="text-meta text-subtle tabular-nums">{plural(item.count, "post")}</p>
    </Card>
  );
}

function PerfSkeleton() {
  return (
    <div role="status" aria-label="Loading the performance log" className="grid grid-cols-1 gap-8">
      <Card pad="p-4 sm:p-6" className="grid grid-cols-1 gap-3">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-2 w-full rounded-full" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </Card>
      <Card pad="p-4 sm:p-6">
        <SkeletonText lines={5} />
      </Card>
    </div>
  );
}

export default function PerfPanel({ week, posts, syncTrigger }: PerfPanelProps) {
  const toast = useToast();
  const [perf, setPerf] = useState<PerfState | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [confirmReset, setConfirmReset] = useState(false);
  const [manualOpen, setManualOpen] = useState(() => posts.length === 0);
  const { busy, error, setError, run } = useAction<"reset" | "load">();

  async function loadPerf(isCancelled: () => boolean = () => false) {
    const r = await apiJson("GET /api/perf", { query: { sync: "true" } });
    if (isCancelled()) return;
    const normalized = r.ok ? parsePerf(r.data) : null;
    if (normalized) {
      setPerf(normalized);
      setUnavailable(false);
    } else setUnavailable(true);
    setLoading(false);
  }

  useMountLoad(loadPerf, [syncTrigger]);

  async function handleReset() {
    setConfirmReset(false);
    const r = await run("reset", () => apiJson("DELETE /api/perf", { networkError: NET }));
    if (!r) return;
    if (!r.ok) return setError(errorText(r.data, "Could not reset performance log."));
    await loadPerf();
    toast({ message: "Performance log reset." });
  }

  const loggedCount = perf?.loggedCount ?? 0;
  const threshold = perf?.threshold ?? 20;
  const active = perf?.active ?? false;
  const enabled = perf?.enabled ?? true;
  const remaining = Math.max(0, threshold - loggedCount);
  const pct = Math.min(100, Math.round((loggedCount / Math.max(1, threshold)) * 100));
  const needed = `${remaining} more logged post${remaining === 1 ? "" : "s"} needed before angle ranking turns on.`;

  return (
    <section {...tabPanelProps("week", "performance")} aria-busy={loading || undefined} className="grid grid-cols-1 gap-8">
      <div>
        <SectionHeader
          title="Performance loop"
          description="Log reach per post. Once enough is logged, new angles are ranked by what travelled."
          actions={
            <Button type="button" variant="danger" size="sm" icon="trash-2" loading={busy === "reset"} disabled={loading || unavailable || busy !== "" || loggedCount === 0} onClick={() => setConfirmReset(true)}>
              Reset log
            </Button>
          }
        />
        <div className="flex flex-wrap items-start gap-2 has-[p]:mt-4">
          <Alert mode="live" className="min-w-0 grow basis-72">
            {error}
          </Alert>
          {error && (
            <Button type="button" variant="secondary" icon="refresh-cw" disabled={busy !== ""} onClick={() => void handleReset()}>
              Try again
            </Button>
          )}
        </div>
      </div>

      {loading ? (
        <PerfSkeleton />
      ) : unavailable || !perf ? (
        <div className="flex flex-wrap items-start gap-2">
          <Alert mode="bare" className="min-w-0 grow basis-72">
            Could not load the performance log from /api/perf. Week planning still works. Check that the app is running, then try again.
          </Alert>
          <Button type="button" variant="secondary" icon="refresh-cw" loading={busy === "load"} onClick={() => void run("load", () => loadPerf())}>
            Try again
          </Button>
        </div>
      ) : (
        <>
          <UnreadableNotice files={perf.unreadable} />
          <Card pad="p-4 sm:p-6" className="grid grid-cols-1 gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
              <p className="text-sm text-muted">
                <span className="text-xl font-semibold text-foreground tabular-nums">{loggedCount}</span> of <span className="tabular-nums">{threshold}</span> posts logged
              </p>
              <Badge tone={active ? "success" : "neutral"} icon={active ? "trending-up" : "clock"}>
                {active ? "Ranking active" : enabled ? "Ranking off" : "Loop off"}
              </Badge>
            </div>
            <div
              role="progressbar"
              aria-label="Performance loop progress"
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-2 w-full overflow-hidden rounded-full border border-border bg-sunken"
            >
              <div className={active ? "h-full origin-left bg-success-text" : "h-full origin-left bg-muted"} style={{ transform: `scaleX(${pct / 100})` }} />
            </div>
            <p className="text-sm text-muted">
              {!enabled ? (
                <>
                  Performance loop is turned off in Settings.{" "}
                  <Link href="/settings" className={buttonClass("link")}>
                    Open Settings
                  </Link>
                </>
              ) : active ? (
                "Angle ranking is active based on your logged reach and edit ratings."
              ) : (
                needed
              )}
            </p>
          </Card>

          {enabled && (
            <section aria-labelledby="perf-insights-heading" className="grid grid-cols-1 gap-4">
              <SectionHeader as="h3" id="perf-insights-heading" title="Ranked angle insights" description="Topic and format pairs, best average reach first." />
              {active && perf.ranked.length > 0 ? (
                <ol className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {perf.ranked.map((item, idx) => (
                    <Insight key={`${item.topic}-${item.format}-${idx}`} item={item} rank={idx + 1} />
                  ))}
                </ol>
              ) : active ? (
                <EmptyState icon="chart-column" title="No angle has enough posts to rank yet">
                  No topic + format pair has at least 3 logged posts yet. Log reach for more posts on the same topic and format.
                </EmptyState>
              ) : (
                <EmptyState icon="chart-column" title="Not enough logged posts to rank angles">
                  Ranking starts at {threshold} logged posts, and a topic and format pair needs at least 3. Log reach in the table below.
                </EmptyState>
              )}
            </section>
          )}

          <section aria-labelledby="perf-reach-heading" className="grid grid-cols-1 gap-4">
            <SectionHeader
              as="h3"
              id="perf-reach-heading"
              title={`Reach for ${week}`}
              description={posts.length === 0 ? "This week has no posts yet. You can still log a post from another day below." : "One row per post. Leave a row blank if you did not post it."}
            />
            {posts.length > 0 && <ReachTable key={week} week={week} rows={posts} entries={perf.entries} onSaved={() => loadPerf()} />}
            <ManualReach primary={posts.length === 0} open={manualOpen} onToggle={setManualOpen} onSaved={() => loadPerf()} />
          </section>
        </>
      )}

      <Dialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        size="sm"
        title="Reset the performance log?"
        description="This cannot be undone."
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setConfirmReset(false)}>
              Keep log
            </Button>
            <Button type="button" variant="danger" icon="trash-2" onClick={() => void handleReset()}>
              Reset log
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          Every logged reach and follower number is deleted ({plural(loggedCount, "logged post")}). Angle ranking turns off until {threshold} posts are logged again. Your posts are not changed.
        </p>
      </Dialog>
    </section>
  );
}
