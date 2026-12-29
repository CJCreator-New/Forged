"use client";

import { useState, type Ref } from "react";
import { Alert, Button, EmptyState, Icon, Skeleton, SkeletonText, Spinner, Tabs, cls, cx, tabPanelProps, type TabItem } from "@/components/ui";
import { platformLabel } from "@/lib/client/parsers";
import { STATUS_LOOK, initialSnapshot, tabName, type ChannelSnapshot } from "./channel-status";
import ResultCard from "./result-card";
import { ViewHeader } from "./view-header";
import type { DraftResult, PostLength } from "./helpers";

const TABS_ID = "daily-channel";
const SPLIT = "grid grid-cols-1 gap-6 @3xl:grid-cols-[minmax(0,1fr)_18.75rem]";
const SIDE = "grid min-w-0 grid-cols-1 content-start gap-4 @xl:grid-cols-2 @3xl:grid-cols-1";

type DraftsStepProps = {
  headingRef?: Ref<HTMLHeadingElement>;
  loading: boolean;
  error: string;
  results: DraftResult[];
  draftRun: number;
  date: string;
  usedTopic: string;
  picked: string;
  defaultLength: PostLength;
  snapshots: Record<string, ChannelSnapshot>;
  onSnapshot: (platform: string, snapshot: ChannelSnapshot) => void;
  onRetry: () => void;
  onRetryChannel?: (platform: string) => void;
  retryingPlatforms?: Record<string, boolean>;
  channelErrors?: Record<string, string>;
  onBackToAngles: () => void;
};

function tabOf(r: DraftResult, snapshot: ChannelSnapshot): TabItem<string> {
  const look = STATUS_LOOK[snapshot.status];
  const name = platformLabel(r.platform);
  const drafted = r.path !== "";
  return {
    id: r.platform,
    label: (
      <>
        <span aria-hidden="true" className="inline-flex items-center gap-1.5 max-sm:-mx-2">
          {snapshot.status === "working" ? <Spinner className={look.ink} /> : <Icon name={look.icon} size={16} className={look.ink} />}
          {name}
        </span>
        <span className="sr-only">{tabName(name, look.label, drafted ? snapshot.chars : null)}</span>
      </>
    ),
    meta: drafted ? (
      <span aria-hidden="true" className="text-xs font-normal tabular-nums text-subtle max-md:hidden">
        {snapshot.chars}
      </span>
    ) : undefined,
  };
}

function DraftsSkeleton() {
  return (
    <div aria-hidden="true" className="@container mt-6">
      <div className={SPLIT}>
        <div className={cx(cls.card, "min-w-0")}>
          <div className="grid grid-cols-1 gap-4 p-4 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="grid min-w-0 flex-1 gap-2">
                <Skeleton className="h-5 w-32 max-w-full" />
                <Skeleton className="h-3 w-48 max-w-full" />
              </div>
              <Skeleton className="h-8 w-20 shrink-0" />
            </div>
            <SkeletonText lines={8} className="max-w-[68ch] py-1" />
          </div>
          <div className="flex flex-wrap gap-2 border-t border-border p-4 sm:px-6">
            <Skeleton className="h-(--control) w-24 rounded-lg" />
            <Skeleton className="h-(--control) w-24 rounded-lg" />
            <Skeleton className="h-(--control) w-28 rounded-lg" />
            <Skeleton className="ml-auto h-(--control) w-32 rounded-lg" />
          </div>
        </div>
        <div className={SIDE}>
          {["Checks", "Review", "File"].map((label) => (
            <div key={label} className={cx(cls.card, "grid gap-3 p-4")}>
              <Skeleton className="h-5 w-20" />
              <SkeletonText lines={2} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function DraftsStep(props: DraftsStepProps) {
  const { headingRef, loading, error, results, snapshots } = props;
  const [tab, setTab] = useState<string>(results[0]?.platform ?? "");
  const current = results.some((r) => r.platform === tab) ? tab : (results[0]?.platform ?? "");
  const ready = !loading && results.length > 0;
  return (
    <section aria-labelledby="daily-drafts-title">
      <ViewHeader
        id="daily-drafts-title"
        headingRef={headingRef}
        title="Your drafts"
        description={loading ? "Drafting one post per channel. This can take a minute." : "Saved as you go. Nothing is posted anywhere."}
        actions={
          ready ? (
            <Tabs
              idBase={TABS_ID}
              label="Channels"
              className="max-sm:grid max-sm:w-full"
              tabs={results.map((r) => tabOf(r, snapshots[r.platform] ?? initialSnapshot(r)))}
              value={current}
              onChange={setTab}
            />
          ) : loading ? (
            <Skeleton className="h-12.5 w-88 max-w-full rounded-xl max-sm:w-full" />
          ) : undefined
        }
      />
      <p role="status" className="sr-only">
        {loading ? "Drafting your posts." : ready ? "Drafts ready." : ""}
      </p>

      <Alert mode="live" className="not-empty:mt-6">
        {error}
      </Alert>
      {error !== "" && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button type="button" variant="primary" icon="rotate-ccw" onClick={props.onRetry}>
            Try again
          </Button>
          <Button type="button" variant="ghost" onClick={props.onBackToAngles}>
            Pick another angle
          </Button>
        </div>
      )}

      {loading && <DraftsSkeleton />}

      {!loading && error === "" && results.length === 0 && (
        <EmptyState
          className="mt-6"
          icon="file-text"
          title="No drafts came back"
          action={
            <Button type="button" variant="secondary" onClick={props.onBackToAngles}>
              Pick another angle
            </Button>
          }
        >
          The angle did not produce any posts. Go back and draft it again, or pick a different one.
        </EmptyState>
      )}

      {results.map((r) => (
        <div key={r.platform} {...tabPanelProps(TABS_ID, r.platform)} hidden={loading || r.platform !== current} className="mt-6 rounded-xl">
          <ResultCard
            key={`${props.draftRun}-${r.path}`}
            r={r}
            date={props.date}
            usedTopic={props.usedTopic}
            picked={props.picked}
            defaultLength={props.defaultLength}
            onSnapshot={props.onSnapshot}
            onRetryChannel={props.onRetryChannel}
            retrying={Boolean(props.retryingPlatforms?.[r.platform])}
            retryError={props.channelErrors?.[r.platform] ?? ""}
            onBackToAngles={props.onBackToAngles}
          />
        </div>
      ))}
    </section>
  );
}
