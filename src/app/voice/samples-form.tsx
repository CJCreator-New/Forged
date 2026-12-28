"use client";

import { useEffect, useRef, type FormEvent, type Ref } from "react";
import { Alert, Button, Field, SectionHeader, StatusText, TextArea } from "@/components/ui";
import { BuildingSkeleton, VOICE_FILE } from "./guide-view";
import { MAX_SAMPLES, MAX_SAMPLE_CHARS, MIN_SAMPLES, checkSamples, sampleHint } from "./samples";

export type FormMode = "build" | "rebuild" | "unknown";

const LIMIT = MAX_SAMPLE_CHARS.toLocaleString("en-US");

const COPY: Record<FormMode, { title: string; submit: string; note: string | null }> = {
  build: { title: "Add your writing samples", submit: "Build voice guide", note: null },
  rebuild: {
    title: "Rebuild from samples",
    submit: "Rebuild voice guide",
    note: `Rebuilding replaces the guide saved in ${VOICE_FILE}. Copy the current guide first if you want to keep it.`,
  },
  unknown: {
    title: "Build a guide from samples",
    submit: "Build voice guide",
    note: `If ${VOICE_FILE} already holds a guide, building a new one replaces it.`,
  },
};

export type SamplesFormProps = {
  mode: FormMode;
  samples: string[];
  onChange: (next: string[]) => void;
  locked: boolean;
  busy: boolean;
  error: string;
  onSubmit: (e: FormEvent) => void;
  titleRef?: Ref<HTMLHeadingElement>;
};

export function SamplesForm({ mode, samples, onChange, locked, busy, error, onSubmit, titleRef }: SamplesFormProps) {
  const copy = COPY[mode];
  const check = checkSamples(samples);
  const canRemove = samples.length > MIN_SAMPLES;
  const canAdd = samples.length < MAX_SAMPLES;
  const focusNext = useRef<string | null>(null);
  const alertRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!focusNext.current) return;
    document.getElementById(focusNext.current)?.focus();
    focusNext.current = null;
  }, [samples.length]);

  useEffect(() => {
    if (error) alertRef.current?.scrollIntoView({ block: "nearest" });
  }, [error]);

  function add() {
    if (!canAdd) return;
    focusNext.current = `voice-sample-${samples.length}`;
    onChange([...samples, ""]);
  }

  function remove(idx: number) {
    if (!canRemove) return;
    focusNext.current = "voice-add-sample";
    onChange(samples.filter((_, i) => i !== idx));
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-6">
      <SectionHeader
        id="voice-samples-title"
        title={
          <span ref={titleRef} tabIndex={-1}>
            {copy.title}
          </span>
        }
        description={`Paste ${MIN_SAMPLES} to ${MAX_SAMPLES} posts or paragraphs you wrote yourself, up to ${LIMIT} characters each.`}
      />
      {copy.note && (
        <Alert mode="bare" role="note" tone="warning">
          {copy.note}
        </Alert>
      )}

      <ol aria-labelledby="voice-samples-title" className="grid gap-4">
        {samples.map((sample, idx) => {
          const n = idx + 1;
          const id = `voice-sample-${idx}`;
          const length = check.trimmed[idx].length;
          const tooLong = check.tooLong.includes(idx);
          return (
            <li key={idx} className="grid gap-1.5">
              <Field id={id} label={`Sample ${n}`} error={tooLong ? `Sample ${n} is too long. Shorten it to ${LIMIT} characters or fewer.` : undefined}>
                <TextArea
                  value={sample}
                  onChange={(e) => onChange(samples.map((s, i) => (i === idx ? e.target.value : s)))}
                  rows={5}
                  disabled={locked}
                  aria-describedby={`${id}-count`}
                  placeholder={idx === 0 ? "e.g. Most teams automate the step that was never slow. The delay sits in the handoff." : undefined}
                />
              </Field>
              <div className="flex min-h-(--control-sm) flex-wrap items-center justify-between gap-x-3">
                <p id={`${id}-count`} className="text-meta text-subtle tabular-nums">
                  {length.toLocaleString("en-US")} of {LIMIT} characters
                </p>
                {canRemove && (
                  <Button type="button" variant="ghost" size="sm" icon="x" aria-label={`Remove sample ${n}`} onClick={() => remove(idx)} disabled={locked}>
                    Remove
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button type="button" id="voice-add-sample" variant="secondary" icon="plus" onClick={add} disabled={locked || !canAdd}>
          Add sample
        </Button>
        <p className="text-meta text-subtle tabular-nums">
          {samples.length} of {MAX_SAMPLES} samples
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-border pt-6">
        <Button type="submit" variant="primary" icon="wand-sparkles" loading={busy} disabled={locked || !check.ready}>
          {busy ? "Building guide…" : copy.submit}
        </Button>
        <StatusText className="min-w-0 flex-1 basis-48">
          {busy ? `Building your guide from ${samples.length} samples. This can take a minute.` : sampleHint(samples, check)}
        </StatusText>
      </div>

      <div ref={alertRef} className="grid gap-4">
        <Alert mode="live">{error}</Alert>
        {busy && <BuildingSkeleton />}
      </div>
    </form>
  );
}
