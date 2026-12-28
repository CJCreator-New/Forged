import type { Ref } from "react";
import { Alert, Badge, Button, Card, Segmented, Switch, TextArea, cls, cx } from "@/components/ui";
import type { PerfState } from "@/lib/client/parsers";
import { countLabel, type PostLength } from "./helpers";
import { LENGTH_OPTIONS } from "./result-card-model";

export const TOPIC_MAX = 300;

type TopicStepProps = {
  headingRef?: Ref<HTMLHeadingElement>;
  topic: string;
  busy: boolean;
  onTopicChange: (value: string) => void;
  onSubmit: () => void;
  trendMode: boolean | null;
  humanise: boolean | null;
  length: PostLength;
  saving: boolean;
  optionsError: string;
  onTrendMode: () => void;
  onHumanise: () => void;
  onLength: (next: PostLength) => void;
  perf: PerfState | null;
};

function trendCaption(trendMode: boolean | null): string {
  if (trendMode === null) return "Options could not be loaded. Check them in Settings.";
  return trendMode ? "Trend mode is on, so angles draw on a live web search." : "Trend mode is off, so angles come from your topic only.";
}

export function TopicStep(props: TopicStepProps) {
  const { headingRef, topic, busy, trendMode, humanise, length, saving, optionsError, perf } = props;
  return (
    <div className="grid gap-8">
      <Card
        as="form"
        aria-labelledby="daily-topic-title"
        pad="p-4 sm:p-6"
        append="grid gap-6"
        onSubmit={(e) => {
          e.preventDefault();
          props.onSubmit();
        }}
      >
        <div>
          <h2 id="daily-topic-title" ref={headingRef} tabIndex={-1} className="scroll-mt-28 rounded-sm text-xl font-semibold text-foreground">
            <label htmlFor="topic">What do you want to post about?</label>
          </h2>
          <p className="mt-0.5 text-meta text-subtle">One sentence is enough. You pick an angle next.</p>
          <TextArea
            id="topic"
            className="mt-4"
            value={topic}
            onChange={(e) => props.onTopicChange(e.target.value)}
            maxLength={TOPIC_MAX}
            rows={3}
            aria-describedby="topic-count"
            placeholder="e.g. Why most onboarding checklists fail in week two"
          />
          <p id="topic-count" className="mt-1.5 text-meta tabular-nums text-subtle">
            {topic.length} of {TOPIC_MAX} characters
          </p>
        </div>

        <div className="grid gap-x-6 gap-y-4 border-t border-border pt-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <div role="group" aria-labelledby="daily-options-title" className="grid min-w-0 gap-1">
            <p id="daily-options-title" className="text-overline uppercase text-subtle">
              Options
            </p>
            <div className="flex flex-wrap items-center gap-x-8 gap-y-1">
              <Switch id="ws-trend-mode" on={trendMode} label="Trend mode" disabled={saving || trendMode === null} onToggle={props.onTrendMode} />
              <Switch id="ws-humanise" on={humanise} label="Humanise" disabled={saving || humanise === null} onToggle={props.onHumanise} />
              <div className="flex min-h-(--control) items-center gap-2.5">
                <span id="ws-length-label" className="text-sm font-medium text-foreground">
                  Length
                </span>
                <Segmented name="ws-length" labelledBy="ws-length-label" value={length} options={LENGTH_OPTIONS} onChange={props.onLength} disabled={saving} />
              </div>
            </div>
            <p className="text-meta text-subtle">{trendCaption(trendMode)}</p>
            <Alert mode="live" size="xs" className="not-empty:mt-2">
              {optionsError}
            </Alert>
          </div>
          <Button type="submit" variant="primary" disabled={busy || topic.trim() === ""} className="max-sm:w-full">
            Get angles
          </Button>
        </div>
      </Card>

      {perf && (
        <section aria-labelledby="whats-working" className="grid gap-3">
          <div>
            <h2 id="whats-working" className="text-lg font-semibold text-foreground">
              What&apos;s working
            </h2>
            <p className="mt-0.5 text-meta tabular-nums text-subtle">Based on {countLabel(perf.loggedCount, "logged post", "logged posts")}</p>
          </div>
          <ul className={cx(cls.card, "divide-y divide-border")}>
            {perf.ranked.slice(0, 5).map((item, idx) => (
              <li key={`${item.topic}-${item.format}-${idx}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
                <div className="min-w-0 flex-1 basis-56">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="wrap-anywhere text-sm font-medium text-foreground">{item.topic}</span>
                    <Badge>{item.format}</Badge>
                  </p>
                  {item.reason && <p className="mt-0.5 wrap-anywhere text-meta text-subtle">{item.reason}</p>}
                </div>
                {item.topic && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    aria-label={`Use topic ${item.topic}`}
                    onClick={() => props.onTopicChange(item.topic.slice(0, TOPIC_MAX))}
                  >
                    Use topic
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
