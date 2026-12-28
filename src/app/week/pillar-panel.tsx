"use client";

import { useState } from "react";
import { Alert, Badge, Button, Card, EmptyState, Field, SectionHeader, SkeletonText, StatusText, TextArea, cls, tabPanelProps, useToast } from "@/components/ui";
import { useFocusLater } from "./focus";
import type { WeekModel } from "./use-week";

const PANEL = tabPanelProps("week", "pillar");
const EDITOR_ID = "pillar-draft-text";

type Props = {
  model: WeekModel;
  draft: string | null;
  onDraft: (text: string | null) => void;
  onGoToBrief: () => void;
};

export function PillarPanel({ model, draft, onDraft: setDraft, onGoToBrief }: Props) {
  const { weekState, pillarText, busy, locked, loadingWeek, problem, brief, length } = model;
  const toast = useToast();
  const focusLater = useFocusLater();
  const [copyError, setCopyError] = useState("");
  const pillar = weekState?.pillar ?? null;
  const modelName = typeof pillar?.data?.model === "string" ? pillar.data.model : null;
  const writing = busy === "all" || busy === "pillar";
  const mine = problem?.scope === "pillar" ? problem : null;

  function startEdit() {
    setDraft(pillarText);
    focusLater(EDITOR_ID);
  }

  function cancelEdit() {
    setDraft(null);
    focusLater(PANEL.id);
  }

  async function save(e?: React.FormEvent) {
    e?.preventDefault();
    if (draft === null) return;
    if (!(await model.savePillar(draft))) return;
    setDraft(null);
    focusLater(PANEL.id);
  }

  async function copy() {
    setCopyError("");
    try {
      await navigator.clipboard.writeText(pillarText);
      toast({ message: "Copied pillar draft." });
    } catch {
      setCopyError("Could not copy to the clipboard. Select the text and copy it by hand.");
    }
  }

  const retry = () => (mine?.again === "save-pillar" ? void save() : model.retry());

  const problemRow = (
    <div className="flex flex-wrap items-start gap-2 has-[p]:mt-4">
      <Alert mode="live" className="min-w-0 grow basis-72">
        {mine?.message ?? copyError}
      </Alert>
      {mine?.again && (
        <Button type="button" variant="secondary" icon="refresh-cw" disabled={locked} onClick={retry}>
          Try again
        </Button>
      )}
    </div>
  );

  return (
    <section {...PANEL} aria-busy={loadingWeek || writing || undefined} className="grid grid-cols-1 gap-6">
      <SectionHeader
        title="Pillar draft"
        description={
          pillar ? (
            <>
              Saved in <span className={cls.path}>content/{pillar.path}</span>
            </>
          ) : (
            "The long-form piece the 21 posts are cut from."
          )
        }
        actions={modelName && <Badge icon="cpu" className="py-0.5 whitespace-normal wrap-anywhere">{modelName}</Badge>}
      />

      {loadingWeek || writing ? (
        <Card pad="p-4 sm:p-6" className="grid grid-cols-1 gap-6">
          <SkeletonText lines={8} className="max-w-[68ch]" />
          <StatusText size="xs">{writing ? "Writing the pillar draft. This can take a minute." : "Loading the pillar draft…"}</StatusText>
        </Card>
      ) : draft !== null ? (
        <Card as="form" onSubmit={save} pad="p-4 sm:p-6">
          <Field id={EDITOR_ID} label="Pillar draft text" help="Plain text or markdown. Saved as pillar.md for this week.">
            <TextArea rows={14} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="e.g. Most automation projects fail at the handoff between people and systems." />
          </Field>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="submit" variant="primary" icon="save" loading={busy === "save-pillar"} disabled={locked || draft.trim() === ""}>
              {busy === "save-pillar" ? "Saving pillar…" : "Save pillar"}
            </Button>
            <Button type="button" variant="ghost" disabled={busy === "save-pillar"} onClick={cancelEdit}>
              Cancel
            </Button>
          </div>
          {problemRow}
        </Card>
      ) : pillarText === "" ? (
        <EmptyState
          icon="file-text"
          title="No pillar draft for this week yet"
          action={
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="primary" icon="arrow-left" onClick={onGoToBrief}>
                Go to brief
              </Button>
              <Button type="button" variant="secondary" icon="pencil" onClick={startEdit}>
                Write it yourself
              </Button>
            </div>
          }
        >
          Generate one from the brief, or write your own. The 21 posts are cut from this piece.
        </EmptyState>
      ) : (
        <Card>
          <div className="p-4 sm:p-6">
            <div className="max-w-[68ch] whitespace-pre-wrap break-words text-read text-foreground">{pillarText}</div>
          </div>
          <div className="border-t border-border px-4 py-3 sm:px-6">
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="secondary" icon="pencil" disabled={locked} onClick={startEdit}>
                Edit pillar
              </Button>
              <Button type="button" variant="ghost" icon="copy" onClick={() => void copy()}>
                Copy pillar
              </Button>
              <Button
                type="button"
                variant="primary"
                icon="wand-sparkles"
                className="sm:ml-auto"
                loading={busy === "posts"}
                disabled={locked}
                onClick={() => void model.generate("posts")}
              >
                {busy === "posts" ? "Generating posts…" : "Generate 21 posts from pillar"}
              </Button>
            </div>
            <StatusText size="xs" className="mt-3 min-h-5">
              {busy === "posts"
                ? "Writing 21 posts from the pillar. This can take a few minutes."
                : `Posts use the brief's output options: ${brief.format === "carousel" ? "carousel" : "text"}, ${length} length. Reviewed and exported posts are kept.`}
            </StatusText>
            {problemRow}
          </div>
        </Card>
      )}
    </section>
  );
}
