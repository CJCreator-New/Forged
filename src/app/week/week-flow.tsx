"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Card, Icon, PageHeader, Skeleton, SkeletonText, Tabs, type TabItem } from "@/components/ui";
import { todayLocal } from "@/lib/client/api";
import { BriefPanel } from "./brief-panel";
import { revealInline, useFocusLater } from "./focus";
import { getCurrentIsoWeek } from "./helpers";
import PerfPanel from "./perf-panel";
import { PillarPanel } from "./pillar-panel";
import { ReplacePillarDialog } from "./replace-pillar-dialog";
import { SchedulePanel } from "./schedule-panel";
import { usePostActions } from "./use-post-actions";
import { UnreadableNotice } from "./unreadable-notice";
import { useWeek, type GenerateAction } from "./use-week";
import { WeekActions, WeekActionsSkeleton, WeekProblem } from "./week-header";

type WeekTab = "brief" | "pillar" | "schedule" | "performance";

const LEDE = "One brief in, a pillar draft and 21 posts out.";
const noSubscribe = () => () => {};
const currentWeek = () => getCurrentIsoWeek();
const noWeek = () => "";

export default function WeekFlow() {
  const initialWeek = useSyncExternalStore(noSubscribe, currentWeek, noWeek);
  if (!initialWeek) {
    return (
      <>
        <PageHeader overline="Week" title="Week planner" lede={LEDE} actions={<WeekActionsSkeleton />} />
        <div role="status" aria-label="Loading week planner" className="mt-8 grid gap-6">
          <Skeleton className="h-12 w-full max-w-md rounded-xl" />
          <Card pad="p-4 sm:p-6">
            <SkeletonText lines={6} />
          </Card>
        </div>
      </>
    );
  }
  return <WeekPlanner initialWeek={initialWeek} />;
}

function Saved() {
  return (
    <span className="inline-flex text-success-text max-sm:sr-only">
      <Icon name="check" size={16} />
      <span className="sr-only">saved</span>
    </span>
  );
}

function WeekPlanner({ initialWeek }: { initialWeek: string }) {
  const [tab, setTab] = useState<WeekTab>("brief");
  const [day, setDay] = useState("");
  const [pillarDraft, setPillarDraft] = useState<{ week: string; text: string } | null>(null);
  const [today] = useState(() => todayLocal());
  const focusLater = useFocusLater();

  function goTo(next: WeekTab) {
    setTab(next);
    focusLater(`week-panel-${next}`);
  }

  const model = useWeek(initialWeek, (action: GenerateAction) => goTo(action === "pillar" ? "pillar" : "schedule"));
  const actions = usePostActions({ onPostUpdated: model.updatePost, onRefreshWeek: model.reloadWeek, onRatingSaved: model.bumpPerf });
  const { week, weekState, counts, loadingWeek } = model;
  const unreadable = weekState === null && model.problem?.scope === "week" && model.problem.again === "load";

  useEffect(() => {
    revealInline(document.getElementById(`week-tab-${tab}`));
  }, [tab]);

  const tabs: TabItem<WeekTab>[] = [
    { id: "brief", label: "Brief", meta: weekState?.brief ? <Saved /> : undefined },
    { id: "pillar", label: "Pillar", meta: weekState?.pillar ? <Saved /> : undefined },
    {
      id: "schedule",
      label: "Schedule",
      meta: (
        <span className="text-meta font-normal text-subtle tabular-nums max-sm:sr-only">
          {counts.total === 0 ? "0/21 posts" : `${counts.reviewed}/${counts.total} reviewed`}
        </span>
      ),
    },
    { id: "performance", label: "Performance" },
  ];

  return (
    <>
      <PageHeader
        overline="Week"
        title="Week planner"
        lede={LEDE}
        actions={<WeekActions model={model} exportPrimary={tab === "schedule" && counts.total > 0 && !loadingWeek} />}
      />
      <WeekProblem model={model} />
      <UnreadableNotice files={weekState?.unreadable} className="mt-6" />
      <ReplacePillarDialog model={model} />
      {!unreadable && (
        <>
          <div className="mt-8">
            <Tabs idBase="week" label="Week sections" tabs={tabs} value={tab} onChange={setTab} className="max-sm:grid max-sm:w-full max-sm:auto-cols-auto max-sm:*:px-2" />
          </div>
          <div className="mt-6">
            {tab === "brief" && <BriefPanel key={week} model={model} />}
            {tab === "pillar" && (
              <PillarPanel
                model={model}
                draft={pillarDraft?.week === week ? pillarDraft.text : null}
                onDraft={(text) => setPillarDraft(text === null ? null : { week, text })}
                onGoToBrief={() => goTo("brief")}
              />
            )}
            {tab === "schedule" && <SchedulePanel model={model} actions={actions} day={day} today={today} onDay={setDay} onGoToBrief={() => goTo("brief")} />}
            {tab === "performance" && <PerfPanel week={week} posts={model.perfPosts} syncTrigger={model.perfSync} />}
          </div>
        </>
      )}
    </>
  );
}
