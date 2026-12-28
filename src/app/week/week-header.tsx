"use client";

import { Alert, Button, Field, Icon, IconButton, Select, Skeleton, TextInput } from "@/components/ui";
import { formatWeekRange } from "./helpers";
import type { WeekModel } from "./use-week";

export function WeekActions({ model, exportPrimary }: { model: WeekModel; exportPrimary: boolean }) {
  const { week, weekInput, weekInputError, savedWeeks, locked, loadingWeek, busy, counts } = model;
  return (
    <div className="flex min-w-0 flex-wrap items-start gap-2">
      <form
        aria-label="Week"
        onSubmit={(e) => {
          e.preventDefault();
          model.submitWeek();
        }}
        className="grid min-w-0 grid-cols-1 gap-1.5"
      >
        <div className="flex flex-wrap items-center gap-1">
          <IconButton label="Previous week" icon="chevron-left" variant="secondary" disabled={locked} onClick={() => model.shiftWeek(-1)} />
          <label htmlFor="week-input" className="sr-only">
            Week, like 2026-W48
          </label>
          <div className="w-36 max-w-full">
            <TextInput
              id="week-input"
              type="text"
              value={weekInput}
              onChange={(e) => model.setWeekInput(e.target.value)}
              placeholder="2026-W48"
              autoComplete="off"
              spellCheck={false}
              aria-describedby="week-hint"
              aria-invalid={weekInputError ? true : undefined}
              className="text-center tabular-nums"
            />
          </div>
          <IconButton label="Next week" icon="chevron-right" variant="secondary" disabled={locked} onClick={() => model.shiftWeek(1)} />
          <IconButton label="Load week" icon="refresh-cw" disabled={locked} aria-busy={busy === "load" || undefined} onClick={model.submitWeek} />
        </div>
        {weekInputError ? (
          <p id="week-hint" role="alert" className="flex max-w-72 items-start gap-1.5 text-meta text-danger-text">
            <Icon name="circle-alert" size={14} className="mt-0.5" />
            <span>{weekInputError}</span>
          </p>
        ) : (
          <p id="week-hint" className="text-meta text-subtle">
            {formatWeekRange(week)}
          </p>
        )}
      </form>
      <Field id="saved-weeks" label="Saved weeks" labelClassName="sr-only">
        <Select
          className="w-40 max-w-full"
          value=""
          disabled={savedWeeks.length === 0}
          onChange={(e) => {
            if (e.target.value) model.selectWeek(e.target.value);
          }}
        >
          <option value="">{savedWeeks.length === 0 && !model.loadingWeek ? "No saved weeks" : "Saved weeks"}</option>
          {savedWeeks.map((w) => (
            <option key={w} value={w}>
              {w}
            </option>
          ))}
        </Select>
      </Field>
      <Button
        type="button"
        variant={exportPrimary ? "primary" : "secondary"}
        icon="download"
        loading={busy === "zip"}
        disabled={locked || loadingWeek || counts.total === 0}
        onClick={() => void model.exportZip()}
      >
        {busy === "zip" ? "Exporting week…" : "Export week"}
      </Button>
    </div>
  );
}

export function WeekActionsSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-wrap items-start gap-2">
      <div className="grid gap-1.5">
        <Skeleton className="h-(--control) w-64 rounded-lg" />
        <Skeleton className="h-4 w-36" />
      </div>
      <Skeleton className="h-(--control) w-40 rounded-lg" />
      <Skeleton className="h-(--control) w-36 rounded-lg" />
    </div>
  );
}

export function WeekProblem({ model }: { model: WeekModel }) {
  const mine = model.problem?.scope === "week" ? model.problem : null;
  return (
    <div className="flex flex-wrap items-start gap-2 has-[p]:mt-6">
      <Alert mode="live" className="min-w-0 grow basis-72">
        {mine?.message}
      </Alert>
      {mine?.again && (
        <Button type="button" variant="secondary" icon="refresh-cw" disabled={model.locked} onClick={model.retry}>
          Try again
        </Button>
      )}
    </div>
  );
}
