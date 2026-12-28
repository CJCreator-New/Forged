"use client";

import { useMemo, useState } from "react";
import { Alert, Badge, Button, Icon, StatusText, Table, Td, TextInput, Th, Tr, useToast } from "@/components/ui";
import { apiJson, errorText } from "@/lib/client/api";
import { PLATFORM_LABELS, type PerfEntry } from "@/lib/client/parsers";
import { useAction } from "@/lib/client/use-action";
import { buildPerfPostPayload, dayLabels, isReachDirty, loggedValue, plural, reachValue, type ReachDraft, type ReachKey } from "./helpers";
import type { PerfPostOption } from "./use-week";

const NET = "Could not reach /api/perf.";
const COLUMNS: readonly { key: ReachKey; label: string }[] = [
  { key: "reach", label: "Reach" },
  { key: "followers", label: "Followers" },
];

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
        const payload = buildPerfPostPayload({
          postId: row.id,
          date: row.date,
          platform: row.platform,
          topic: row.topic,
          format: row.format,
          reach: reachValue(drafts[row.id], entry, "reach"),
          followers: reachValue(drafts[row.id], entry, "followers"),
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
    <form onSubmit={save} className="grid gap-4">
      <Table label={`Reach for ${week}`}>
        <thead className="max-sm:sr-only">
          <Tr>
            <Th>Post</Th>
            {COLUMNS.map((col) => (
              <Th key={col.key} numeric className="w-36">
                {col.label}
              </Th>
            ))}
          </Tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const entry = byId.get(row.id);
            const day = dayLabels(row.date);
            const name = `${day.long} ${PLATFORM_LABELS[row.platform]}`;
            const rowError = rowErrors[row.id];
            return (
              <Tr key={row.id} className="max-sm:grid max-sm:grid-cols-2 max-sm:gap-x-3 max-sm:border-b max-sm:border-border max-sm:px-4 max-sm:py-3 max-sm:last:border-b-0">
                <Td className="max-sm:col-span-2 max-sm:border-b-0 max-sm:px-0 max-sm:pt-0 max-sm:pb-2">
                  <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                    <div className="min-w-0">
                      <p className="font-medium text-foreground">
                        {day.short}, {day.monthDay} · {PLATFORM_LABELS[row.platform]}
                      </p>
                      <p className="break-words text-meta text-subtle">
                        {row.topic} · {row.format === "carousel" ? "Carousel" : "Text"}
                      </p>
                    </div>
                    {loggedValue(entry, "reach") !== "" && (
                      <Badge tone="success" icon="check">
                        Logged
                      </Badge>
                    )}
                  </div>
                  {rowError && (
                    <p id={`reach-error-${row.id}`} className="mt-1 flex items-start gap-1.5 text-meta text-danger-text">
                      <Icon name="circle-alert" size={14} className="mt-0.5" />
                      <span>Not saved. {rowError}</span>
                    </p>
                  )}
                </Td>
                {COLUMNS.map((col) => (
                  <Td key={col.key} numeric className="max-sm:border-b-0 max-sm:p-0">
                    <label htmlFor={`${col.key}-${row.id}`} className="mb-1 block text-left text-meta font-medium text-muted sm:hidden">
                      {col.label}
                    </label>
                    <TextInput
                      id={`${col.key}-${row.id}`}
                      aria-label={`${col.label}, ${name}`}
                      aria-describedby={rowError ? `reach-error-${row.id}` : undefined}
                      type="number"
                      min={0}
                      inputMode="numeric"
                      size="sm"
                      className="text-right tabular-nums"
                      value={reachValue(drafts[row.id], entry, col.key)}
                      onChange={(e) => edit(row.id, col.key, e.target.value)}
                    />
                  </Td>
                ))}
              </Tr>
            );
          })}
        </tbody>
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
          <Alert mode="live" className="min-w-0 flex-1">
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
