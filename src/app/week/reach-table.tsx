"use client";

import { Fragment, useMemo, useState } from "react";
import { Alert, Badge, Button, Icon, StatusText, Table, Td, TextInput, Th, Tr, useToast } from "@/components/ui";
import { apiJson, errorText } from "@/lib/client/api";
import { PLATFORM_LABELS, type PerfEntry } from "@/lib/client/parsers";
import { useAction } from "@/lib/client/use-action";
import { buildPerfPostPayload, dayLabels, groupByDate, isReachDirty, loggedValue, plural, reachValue, type ReachDraft, type ReachKey } from "./helpers";
import type { PerfPostOption } from "./use-week";

const NET = "Could not reach /api/perf.";
const COLUMNS: readonly { key: ReachKey; label: string }[] = [
  { key: "reach", label: "Reach" },
  { key: "followers", label: "Followers" },
];
const GROUP = "px-4 pt-4 pb-1 text-left text-sm font-semibold text-foreground max-sm:px-3";
const GROUP_NEXT = "border-t border-border px-4 pt-4 pb-1 text-left text-sm font-semibold text-foreground max-sm:px-3";

type Props = {
  week: string;
  rows: readonly PerfPostOption[];
  entries: readonly PerfEntry[];
  onSaved: () => Promise<void>;
};

export function ReachTable({ week, rows, entries, onSaved }: Props) {
  const toast = useToast();
  const [drafts, setDrafts] = useState<Record<string, ReachDraft>>({});
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const { busy, error, setError, run } = useAction<"save">();
  const byId = useMemo(() => new Map(entries.flatMap((e) => (typeof e.post_id === "string" ? [[e.post_id, e] as const] : []))), [entries]);
  const groups = useMemo(() => groupByDate(rows), [rows]);
  const dirty = rows.filter((row) => isReachDirty(drafts[row.id], byId.get(row.id)));

  function edit(id: string, key: ReachKey, value: string) {
    setDrafts((all) => ({ ...all, [id]: { ...all[id], [key]: value } }));
  }

  async function save(e?: React.FormEvent) {
    e?.preventDefault();
    if (dirty.length === 0) return;
    const result = await run("save", async () => {
      const saved: string[] = [];
      const failed: Record<string, string> = {};
      for (const row of dirty) {
        const entry = byId.get(row.id);
        const metric = (key: ReachKey) => {
          const val = reachValue(drafts[row.id], entry, key);
          if (val.trim() !== "") return val;
          return loggedValue(entry, key) !== "" ? "" : undefined;
        };
        const payload = buildPerfPostPayload({
          postId: row.id,
          date: row.date,
          platform: row.platform,
          topic: row.topic,
          format: row.format,
          reach: metric("reach"),
          followers: metric("followers"),
        });
        const r = await apiJson("POST /api/perf", { body: payload, networkError: NET });
        if (r.ok) saved.push(row.id);
        else failed[row.id] = errorText(r.data, "Could not save performance metrics.");
      }
      return { saved, failed };
    });
    if (!result) return;
    await onSaved();
    setDrafts((all) => {
      const next = { ...all };
      for (const id of result.saved) delete next[id];
      return next;
    });
    setRowErrors(result.failed);
    const failures = Object.values(result.failed);
    if (failures.length > 0) setError(failures.length === 1 ? failures[0] : `${plural(failures.length, "row")} not saved. ${failures[0]}`);
    if (result.saved.length > 0) toast({ message: `Saved reach for ${plural(result.saved.length, "post")}.` });
  }

  return (
    <form onSubmit={save} className="grid grid-cols-1 gap-4">
      <Table label={`Reach and followers by post, ${week}`}>
        <thead>
          <Tr>
            <Th className="max-sm:px-3">Post</Th>
            {COLUMNS.map((col) => (
              <Th key={col.key} numeric className="w-24 max-sm:px-2 sm:w-36">
                {col.label}
              </Th>
            ))}
          </Tr>
        </thead>
        {groups.map((group, at) => {
          const day = dayLabels(group.date);
          return (
            <tbody key={group.date}>
              <Tr>
                <th scope="rowgroup" colSpan={3} className={at === 0 ? GROUP : GROUP_NEXT}>
                  {day.long}, {day.monthDay}
                </th>
              </Tr>
              {group.rows.map((row) => {
                const entry = byId.get(row.id);
                const name = `${day.long} ${PLATFORM_LABELS[row.platform]}`;
                const rowError = rowErrors[row.id];
                return (
                  <Fragment key={row.id}>
                    <Tr>
                      <th scope="row" className="px-4 py-2 text-left align-middle font-normal max-sm:px-3">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-medium text-foreground">{PLATFORM_LABELS[row.platform]}</span>
                          <span className="min-w-0 break-words text-meta text-subtle max-sm:hidden">
                            {row.topic} · {row.format === "carousel" ? "Carousel" : "Text"}
                          </span>
                          {loggedValue(entry, "reach") !== "" && (
                            <>
                              <Badge tone="success" icon="check" className="max-sm:hidden">
                                Logged
                              </Badge>
                              <span className="inline-flex text-success-text sm:hidden">
                                <Icon name="check" size={16} />
                                <span className="sr-only">Logged</span>
                              </span>
                            </>
                          )}
                        </span>
                      </th>
                      {COLUMNS.map((col) => (
                        <td key={col.key} className="px-4 py-2 align-middle max-sm:px-2">
                          <TextInput
                            aria-label={`${col.label}, ${name}`}
                            aria-describedby={rowError ? `reach-error-${row.id}` : undefined}
                            aria-invalid={rowError ? true : undefined}
                            type="number"
                            min={0}
                            inputMode="numeric"
                            size="sm"
                            className="text-right tabular-nums"
                            value={reachValue(drafts[row.id], entry, col.key)}
                            onChange={(e) => edit(row.id, col.key, e.target.value)}
                          />
                        </td>
                      ))}
                    </Tr>
                    {rowError && (
                      <Tr>
                        <Td colSpan={3} className="max-sm:px-3">
                          <p id={`reach-error-${row.id}`} className="flex items-start gap-1.5 text-meta text-danger-text">
                            <Icon name="circle-alert" size={14} className="mt-0.5" />
                            <span className="min-w-0 break-words">
                              {PLATFORM_LABELS[row.platform]} not saved. {rowError}
                            </span>
                          </p>
                        </Td>
                      </Tr>
                    )}
                  </Fragment>
                );
              })}
              <Tr aria-hidden="true">
                <td colSpan={3} className="h-2" />
              </Tr>
            </tbody>
          );
        })}
      </Table>
      <div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button type="submit" variant="primary" icon="save" loading={busy === "save"} disabled={dirty.length === 0}>
            {busy === "save" ? "Saving reach…" : "Save reach"}
          </Button>
          <StatusText size="xs" className="tabular-nums">
            {dirty.length > 0 ? `${plural(dirty.length, "row")} changed, not saved yet.` : "Type the reach next to a post, then save."}
          </StatusText>
        </div>
        <div className="flex flex-wrap items-start gap-2 has-[p]:mt-4">
          <Alert mode="live" className="min-w-0 grow basis-72">
            {error}
          </Alert>
          {error && (
            <Button type="button" variant="secondary" icon="refresh-cw" disabled={busy !== ""} onClick={() => void save()}>
              Try again
            </Button>
          )}
        </div>
      </div>
    </form>
  );
}
