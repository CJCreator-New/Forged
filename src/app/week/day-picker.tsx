"use client";

import type { KeyboardEvent } from "react";
import { Icon, Spinner, cx, type IconName } from "@/components/ui";
import type { Channel } from "@/lib/schemas/enums";
import { plural, type CellState, type DayLabels, type PostCounts } from "./helpers";

export type CellView = { channel: Channel; label: string; state: CellState; busy: boolean; line: string };
export type DayView = { date: string; labels: DayLabels; counts: PostCounts; cells: CellView[] };

export const CELL: Record<CellState, { word: string; icon: IconName; ink: string }> = {
  empty: { word: "Empty", icon: "minus", ink: "text-subtle" },
  draft: { word: "Draft", icon: "pencil", ink: "text-muted" },
  "needs-review": { word: "Needs review", icon: "eye", ink: "text-warning-text" },
  blocked: { word: "Blocked", icon: "circle-x", ink: "text-danger-text" },
  reviewed: { word: "Reviewed", icon: "check", ink: "text-success-text" },
  rendered: { word: "Rendered", icon: "images", ink: "text-muted" },
  exported: { word: "Exported", icon: "download", ink: "text-success-text" },
};

export const dayTabId = (idBase: string, date: string) => `${idBase}-tab-${date}`;

export function daySummary(counts: PostCounts): string {
  if (counts.total === 0) return "no posts";
  const blocked = counts.blocked > 0 ? `, ${counts.blocked} blocked` : "";
  return `${counts.reviewed} of ${counts.total} reviewed${blocked}`;
}

function DayMeta({ counts }: { counts: PostCounts }) {
  if (counts.total === 0) return <span className="text-xs text-subtle">–</span>;
  const done = counts.reviewed === counts.total;
  const icon: IconName | null = counts.blocked > 0 ? "circle-alert" : done ? "check" : null;
  return (
    <span className={cx("inline-flex items-center gap-0.5 text-xs tabular-nums", counts.blocked > 0 ? "text-danger-text" : done ? "text-success-text" : "text-subtle")}>
      {icon && <Icon name={icon} size={14} />}
      {counts.reviewed}/{counts.total}
    </span>
  );
}

type Props = {
  idBase: string;
  days: readonly DayView[];
  value: string;
  onChange: (date: string) => void;
};

export function DayPicker({ idBase, days, value, onChange }: Props) {
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const vertical = getComputedStyle(e.currentTarget).gridAutoFlow.startsWith("row");
    const forward = vertical ? "ArrowDown" : "ArrowRight";
    const back = vertical ? "ArrowUp" : "ArrowLeft";
    const at = days.findIndex((d) => d.date === value);
    const last = days.length - 1;
    const next = e.key === "Home" ? 0 : e.key === "End" ? last : e.key === forward ? (at + 1) % days.length : e.key === back ? (at + last) % days.length : -1;
    if (next < 0) return;
    e.preventDefault();
    onChange(days[next].date);
    document.getElementById(dayTabId(idBase, days[next].date))?.focus();
  }

  return (
    <div
      role="tablist"
      aria-label="Days of the week"
      onKeyDown={onKeyDown}
      className="grid grid-flow-col grid-cols-[repeat(7,minmax(2.75rem,1fr))] overflow-x-auto rounded-xl border border-border bg-sunken p-1 @2xl:grid-flow-row @2xl:grid-cols-1 @2xl:gap-1 @2xl:overflow-visible @2xl:bg-surface @2xl:shadow-1"
    >
      {days.map((day) => {
        const selected = day.date === value;
        return (
          <button
            key={day.date}
            type="button"
            role="tab"
            id={dayTabId(idBase, day.date)}
            aria-selected={selected}
            aria-controls={`${idBase}-panel-${day.date}`}
            aria-label={`${day.labels.long}, ${day.labels.monthDay}: ${daySummary(day.counts)}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(day.date)}
            className={cx(
              "grid min-w-0 grid-cols-1 content-start gap-2 rounded-lg border px-1 py-2 transition-[background-color,border-color,color,box-shadow] @2xl:px-3 @2xl:py-2.5 @2xl:text-left",
              selected
                ? "border-border bg-surface text-foreground shadow-1 forced-colors:outline-2 @2xl:border-accent-line @2xl:bg-accent-soft @2xl:shadow-none"
                : "border-transparent text-muted hover:text-foreground @2xl:hover:bg-sunken",
            )}
          >
            <span className="grid justify-items-center gap-0.5 @2xl:flex @2xl:items-baseline @2xl:gap-2">
              <span className={cx("text-xs @2xl:text-sm", selected ? "font-semibold" : "font-medium")}>{day.labels.short}</span>
              <span className={cx("text-base tabular-nums @2xl:text-meta @2xl:font-normal @2xl:text-subtle", selected ? "font-semibold text-foreground" : "font-medium")}>
                <span className="hidden @2xl:inline">{day.labels.month} </span>
                {day.labels.day}
              </span>
              <span className="@2xl:ml-auto">
                <DayMeta counts={day.counts} />
              </span>
            </span>
            <span aria-hidden="true" className="hidden gap-1 @2xl:grid">
              {day.cells.map((cell) => {
                const look = CELL[cell.state];
                return (
                  <span key={cell.channel} className="grid grid-cols-[4.25rem_6rem_minmax(0,1fr)] items-center gap-2 text-xs">
                    <span className="font-medium text-foreground">{cell.label}</span>
                    <span className={cx("inline-flex items-center gap-1 whitespace-nowrap", look.ink)}>
                      {cell.busy ? <Spinner size={14} /> : <Icon name={look.icon} size={14} />}
                      {cell.busy ? "Working…" : look.word}
                    </span>
                    <span className="truncate font-normal text-subtle">{cell.line}</span>
                  </span>
                );
              })}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function dayCountsLine(counts: PostCounts): string {
  if (counts.total === 0) return "No posts yet";
  const parts = [`${counts.reviewed} of ${counts.total} reviewed`];
  if (counts.exported > 0) parts.push(`${counts.exported} exported`);
  if (counts.blocked > 0) parts.push(`${plural(counts.blocked, "post")} blocked`);
  return parts.join(" · ");
}
