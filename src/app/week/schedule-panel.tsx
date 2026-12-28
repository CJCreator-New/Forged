"use client";

import { Button, Card, EmptyState, Icon, SectionHeader, Skeleton, SkeletonText, StatusText, cls, tabPanelProps } from "@/components/ui";
import { PLATFORM_LABELS } from "@/lib/client/parsers";
import { PLATFORMS } from "@/lib/schemas/enums";
import type { WeekDayPostEntry } from "@/lib/schemas/week";
import { DayPicker, dayCountsLine, dayTabId, type DayView } from "./day-picker";
import { useFocusLater } from "./focus";
import { cellState, countPosts, dayLabels, defaultDay, firstLine, plural } from "./helpers";
import WeekPostCard from "./post-card";
import type { PostActions } from "./use-post-actions";
import type { WeekModel } from "./use-week";

const DAYS = "week-day";
const LAYOUT = "grid gap-4 @2xl:grid-cols-[18rem_minmax(0,1fr)] @2xl:items-start @2xl:gap-6 @4xl:grid-cols-[20rem_minmax(0,1fr)]";

type Props = {
  model: WeekModel;
  actions: PostActions;
  day: string;
  today: string;
  onDay: (date: string) => void;
  onGoToBrief: () => void;
};

function ScheduleSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className={LAYOUT}>
      <Skeleton className="h-16 rounded-xl @2xl:h-96" />
      <div className="grid grid-cols-1 gap-4">
        <StatusText size="xs">{label}</StatusText>
        {PLATFORMS.map((ch) => (
          <Card key={ch} pad="p-4 sm:p-6" className="grid grid-cols-1 gap-4">
            <Skeleton className="h-5 w-32" />
            <SkeletonText lines={4} />
          </Card>
        ))}
      </div>
    </div>
  );
}

export function SchedulePanel({ model, actions, day, today, onDay, onGoToBrief }: Props) {
  const { week, weekDates, days, counts, loadingWeek, busy } = model;
  const focusLater = useFocusLater();
  const writing = busy === "all" || busy === "posts";
  const lookup = new Map<string, WeekDayPostEntry>(days.flatMap((d) => d.posts.map((p) => [`${d.date}|${p.platform}`, p] as const)));
  const active = weekDates.includes(day)
    ? day
    : defaultDay(
        weekDates,
        today,
        days.filter((d) => d.posts.length > 0).map((d) => d.date),
      );

  const views: DayView[] = weekDates.map((date) => {
    const posts = PLATFORMS.map((ch) => lookup.get(`${date}|${ch}`) ?? null);
    return {
      date,
      labels: dayLabels(date),
      counts: countPosts(posts),
      cells: PLATFORMS.map((ch, i) => ({
        channel: ch,
        label: PLATFORM_LABELS[ch],
        state: cellState(posts[i]),
        busy: actions.view({ week, date, channel: ch }).busy !== "",
        line: posts[i] ? firstLine(posts[i].body) : "",
      })),
    };
  });
  const at = Math.max(
    0,
    views.findIndex((v) => v.date === active),
  );
  const view = views[at];
  const headingId = `${DAYS}-heading`;

  function step(to: DayView) {
    onDay(to.date);
    focusLater(headingId);
  }

  return (
    <section {...tabPanelProps("week", "schedule")} aria-busy={loadingWeek || writing || undefined} className="grid grid-cols-1 gap-6">
      <SectionHeader
        title="Schedule"
        description={
          counts.total === 0
            ? "Seven days, three channels each. Pick a day to read and review its posts."
            : `${plural(counts.total, "post")} · ${counts.reviewed} reviewed · ${counts.exported} exported`
        }
      />
      <div className="@container">
        {loadingWeek || writing ? (
          <ScheduleSkeleton label={writing ? "Writing 21 posts. This can take a few minutes." : "Loading the schedule…"} />
        ) : counts.total === 0 || !view ? (
          <EmptyState
            icon="calendar-days"
            title={`No posts for ${week} yet`}
            action={
              <Button type="button" variant="primary" icon="arrow-left" onClick={onGoToBrief}>
                Go to brief
              </Button>
            }
          >
            Write the campaign brief, then generate the week. You get 21 posts: seven days for LinkedIn, Instagram and Facebook.
          </EmptyState>
        ) : (
          <div className={LAYOUT}>
            <DayPicker idBase={DAYS} days={views} value={view.date} onChange={onDay} />
            <div role="tabpanel" id={`${DAYS}-panel-${view.date}`} aria-labelledby={dayTabId(DAYS, view.date)} className="grid min-w-0 grid-cols-1 gap-4">
              <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
                <div className="min-w-0">
                  <h3 id={headingId} tabIndex={-1} className="scroll-mt-24 text-base font-semibold text-foreground">
                    {view.labels.long}, {view.labels.monthDay}
                  </h3>
                  <p className="text-meta text-subtle">
                    Day {at + 1} of 7 · <span className={cls.path}>{view.date}</span>
                  </p>
                </div>
                <p className="text-meta text-subtle tabular-nums">{dayCountsLine(view.counts)}</p>
              </div>
              {PLATFORMS.map((ch) => (
                <WeekPostCard
                  key={`${week}-${view.date}-${ch}`}
                  week={week}
                  date={view.date}
                  dayName={view.labels.long}
                  channel={ch}
                  post={lookup.get(`${view.date}|${ch}`) ?? null}
                  actions={actions}
                />
              ))}
              <div className="flex flex-wrap justify-between gap-2">
                {at > 0 ? (
                  <Button type="button" variant="ghost" size="sm" icon="arrow-left" aria-label={`Previous day: ${views[at - 1].labels.long}`} onClick={() => step(views[at - 1])}>
                    {views[at - 1].labels.long}
                  </Button>
                ) : (
                  <span />
                )}
                {at < views.length - 1 && (
                  <Button type="button" variant="ghost" size="sm" aria-label={`Next day: ${views[at + 1].labels.long}`} onClick={() => step(views[at + 1])}>
                    {views[at + 1].labels.long}
                    <Icon name="arrow-right" size={16} />
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
