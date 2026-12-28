"use client";

import { useState } from "react";
import { Alert, Button, Disclosure, Field, Select, TextInput, useToast } from "@/components/ui";
import { apiJson, errorText, todayLocal } from "@/lib/client/api";
import { PLATFORM_LABELS } from "@/lib/client/parsers";
import { useAction } from "@/lib/client/use-action";
import { PLATFORMS, type Channel, type PostFormat } from "@/lib/schemas/enums";
import { buildPerfPostPayload } from "./helpers";

const NET = "Could not reach /api/perf.";
const EMPTY_METRICS = { reach: "", followers: "" };
type Metric = keyof typeof EMPTY_METRICS;
const METRICS: readonly [Metric, string, string][] = [
  ["reach", "Reach", "e.g. 1200"],
  ["followers", "Followers", "e.g. 540"],
];

type Props = {
  primary: boolean;
  open: boolean;
  onToggle: (open: boolean) => void;
  onSaved: () => Promise<void>;
};

export function ManualReach({ primary, open, onToggle, onSaved }: Props) {
  const toast = useToast();
  const [date, setDate] = useState(() => todayLocal());
  const [platform, setPlatform] = useState<Channel>("linkedin");
  const [topic, setTopic] = useState("");
  const [format, setFormat] = useState<PostFormat>("text");
  const [metrics, setMetrics] = useState(EMPTY_METRICS);
  const { busy, error, setError, run } = useAction<"save">();

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const payload = buildPerfPostPayload({
      date,
      platform,
      topic,
      format,
      reach: metrics.reach.trim() === "" ? undefined : metrics.reach,
      followers: metrics.followers.trim() === "" ? undefined : metrics.followers,
    });
    const r = await run("save", () => apiJson("POST /api/perf", { body: payload, networkError: NET }));
    if (!r) return;
    if (!r.ok) return setError(errorText(r.data, "Could not save performance metrics."));
    await onSaved();
    setMetrics(EMPTY_METRICS);
    toast({ message: "Saved reach for 1 post." });
  }

  return (
    <Disclosure summary="Log a post from outside this week" open={open} onToggle={onToggle}>
      <form onSubmit={save}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field id="manual-date" label="Date">
            <TextInput type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field id="manual-platform" label="Channel">
            <Select
              className="w-full"
              value={platform}
              onChange={(e) => {
                const v = e.target.value;
                if (PLATFORMS.includes(v as Channel)) setPlatform(v as Channel);
              }}
            >
              {PLATFORMS.map((ch) => (
                <option key={ch} value={ch}>
                  {PLATFORM_LABELS[ch]}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="manual-format" label="Format">
            <Select className="w-full" value={format} onChange={(e) => setFormat(e.target.value === "carousel" ? "carousel" : "text")}>
              <option value="text">Text</option>
              <option value="carousel">Carousel</option>
            </Select>
          </Field>
          <Field id="manual-topic" label="Topic" optional help="Groups posts for angle ranking.">
            <TextInput type="text" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. AI Ops" />
          </Field>
          {METRICS.map(([key, label, placeholder]) => (
            <Field key={key} id={`manual-${key}`} label={label} optional={key === "followers"}>
              <TextInput
                type="number"
                min={0}
                inputMode="numeric"
                className="tabular-nums"
                value={metrics[key]}
                onChange={(e) => setMetrics((m) => ({ ...m, [key]: e.target.value }))}
                placeholder={placeholder}
              />
            </Field>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="submit" variant={primary ? "primary" : "secondary"} icon="save" loading={busy === "save"}>
            {busy === "save" ? "Saving entry…" : "Save entry"}
          </Button>
        </div>
        <div className="has-[p]:mt-4">
          <Alert mode="live">{error}</Alert>
        </div>
      </form>
    </Disclosure>
  );
}
