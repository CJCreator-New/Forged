"use client";

import { useState } from "react";
import { Alert, Button, Card, Checkbox, Disclosure, Field, SectionHeader, Select, StatusText, TextArea, TextInput, tabPanelProps } from "@/components/ui";
import type { WeekModel } from "./use-week";

type TextKey = "goal" | "audience" | "topic" | "angle" | "cta" | "link";

const FORMAT_LABEL = { text: "Text", carousel: "Carousel" } as const;
const LENGTH_LABEL = { short: "Short", medium: "Medium", long: "Long" } as const;

export function BriefPanel({ model }: { model: WeekModel }) {
  const { week, brief, patchBrief, length, setLength, busy, locked, loadingWeek, problem } = model;
  const [goalTouched, setGoalTouched] = useState(false);
  const noGoal = locked || loadingWeek || brief.goal.trim() === "";
  const goalError = goalTouched && !loadingWeek && brief.goal.trim() === "" ? "Campaign goal is empty. Add one sentence to generate the week." : "";
  const mine = problem?.scope === "brief" ? problem : null;

  const text = (key: TextKey, label: string, placeholder: string, wide = false) => (
    <Field id={`brief-${key}`} label={label} optional className={wide ? "sm:col-span-2" : undefined}>
      <TextInput type="text" value={brief[key]} disabled={loadingWeek} onChange={(e) => patchBrief({ [key]: e.target.value })} placeholder={placeholder} />
    </Field>
  );

  return (
    <section {...tabPanelProps("week", "brief")} aria-busy={loadingWeek || undefined} className="grid grid-cols-1 gap-6">
      <SectionHeader title="Campaign brief" description={loadingWeek ? `Loading ${week}…` : `For ${week}. The pillar draft and all 21 posts are written from this.`} />
      <Card className="grid grid-cols-1 gap-6" pad="p-4 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id="brief-goal"
            label="Campaign goal"
            help="Required. One sentence on what this week should achieve."
            error={goalError}
            className="sm:col-span-2"
          >
            <TextInput
              type="text"
              value={brief.goal}
              disabled={loadingWeek}
              aria-required="true"
              onChange={(e) => patchBrief({ goal: e.target.value })}
              onBlur={() => setGoalTouched(true)}
              placeholder="e.g. Help ops leaders spot where automation fails in handoffs"
            />
          </Field>
          {text("audience", "Audience", "e.g. Ops managers, product leaders")}
          {text("topic", "Topic or theme", "e.g. AI Ops")}
          {text("angle", "Angle", "e.g. Automation fails at handoffs", true)}
          <Field id="brief-key-points" label="Key points" optional help="One per line." className="sm:col-span-2">
            <TextArea
              rows={3}
              value={brief.keyPoints}
              disabled={loadingWeek}
              onChange={(e) => patchBrief({ keyPoints: e.target.value })}
              placeholder={"e.g. Most automation breaks at human handoffs\nMeasure exception rate before speed"}
            />
          </Field>
          {text("cta", "Call to action", "e.g. Where do your handoffs break?")}
          {text("link", "Link", "e.g. https://example.com/handoffs")}
        </div>

        <Disclosure
          flush
          className="border-t border-border pt-2"
          summary="Output options"
          meta={
            <span className="text-meta font-normal text-subtle">
              {FORMAT_LABEL[brief.format]} · {LENGTH_LABEL[length]}
              {brief.reviewRequired ? " · Review required" : ""}
            </span>
          }
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="brief-format" label="Format">
              <Select className="w-full" value={brief.format} disabled={loadingWeek} onChange={(e) => patchBrief({ format: e.target.value === "carousel" ? "carousel" : "text" })}>
                <option value="text">Text</option>
                <option value="carousel">Carousel</option>
              </Select>
            </Field>
            <Field id="brief-length" label="Length">
              <Select
                className="w-full"
                value={length}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === "short" || v === "medium" || v === "long") setLength(v);
                }}
              >
                <option value="short">Short</option>
                <option value="medium">Medium</option>
                <option value="long">Long</option>
              </Select>
            </Field>
            <Checkbox
              className="sm:col-span-2"
              checked={brief.reviewRequired}
              disabled={loadingWeek}
              help="For healthcare or HR topics."
              onChange={(e) => patchBrief({ reviewRequired: e.target.checked })}
            >
              Require manual review before export
            </Checkbox>
          </div>
        </Disclosure>

        <div className="border-t border-border pt-4">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="primary" icon="wand-sparkles" loading={busy === "all"} disabled={noGoal} onClick={() => void model.generate("all")}>
              {busy === "all" ? "Generating week…" : "Generate pillar and 21 posts"}
            </Button>
            <Button type="button" variant="secondary" loading={busy === "pillar"} disabled={noGoal} onClick={() => void model.generate("pillar")}>
              {busy === "pillar" ? "Generating pillar…" : "Generate pillar only"}
            </Button>
          </div>
          <StatusText size="xs" className="mt-3 min-h-5">
            {busy === "all"
              ? "Writing the pillar draft and 21 posts. This can take a few minutes."
              : busy === "pillar"
                ? "Writing the pillar draft. This can take a minute."
                : busy === "posts"
                  ? "Writing 21 posts from the pillar. This can take a few minutes."
                  : "Saves the brief, then writes 7 days for LinkedIn, Instagram and Facebook."}
          </StatusText>
          <div className="flex flex-wrap items-start gap-2 has-[p]:mt-3">
            <Alert mode="live" className="min-w-0 grow basis-72">
              {mine?.message}
            </Alert>
            {mine?.again && (
              <Button type="button" variant="secondary" icon="refresh-cw" disabled={locked} onClick={model.retry}>
                Try again
              </Button>
            )}
          </div>
        </div>
      </Card>
    </section>
  );
}
