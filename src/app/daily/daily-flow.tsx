"use client";

import Link from "next/link";
import { useState } from "react";
import { apiJson, errorText } from "@/lib/client/api";
import { useAction, useMountLoad } from "@/lib/client/use-action";
import { Alert, Button, Card, Field, Select, Switch, TextArea } from "@/components/ui";
import ResultCard from "./result-card";
import {
  buildCarouselHref,
  extractIdeaSlug,
  normalizeDraftResults,
  type DraftResult,
  type PostLength,
} from "./helpers";
import { parsePerf, activeRanking, type PerfState } from "@/lib/client/parsers";

type Angle = { title: string; hooks: string[]; format: string; why_it_could_travel: string };
type FeatureKey = "trend_mode" | "humanise" | "length";
const H2 = "text-lg font-semibold text-foreground";
const str = (v: unknown, fallback: string) => (typeof v === "string" ? v : fallback);

export default function DailyFlow({ initialTopic = "" }: { initialTopic?: string }) {
  const [trendModeOn, setTrendModeOn] = useState<boolean | null>(null);
  const [humaniseOn, setHumaniseOn] = useState<boolean | null>(null);
  const [defaultLength, setDefaultLength] = useState<PostLength>("medium");
  const [featuresLoaded, setFeaturesLoaded] = useState(false);
  const [perfInsights, setPerfInsights] = useState<PerfState | null>(null);

  const [topic, setTopic] = useState(initialTopic);
  const [date, setDate] = useState("");
  const [usedTopic, setUsedTopic] = useState("");
  const [ideasPath, setIdeasPath] = useState("");
  const [angles, setAngles] = useState<Angle[]>([]);
  const [results, setResults] = useState<DraftResult[]>([]);
  const { busy, error, setError, run } = useAction<"angles" | "draft">();
  const { busy: savingFeature, run: runFeature } = useAction<FeatureKey>();
  const [picked, setPicked] = useState("");

  useMountLoad(async (cancelled) => {
    await Promise.all([
      apiJson<unknown>("/api/features").then(({ ok, data: rows }) => {
        if (cancelled()) return;
        setFeaturesLoaded(true);
        if (!ok || !Array.isArray(rows)) return;
        const get = (k: string) => (rows as { key: string; currentValue: unknown }[]).find((r) => r.key === k)?.currentValue;
        setTrendModeOn(get("trend_mode") === true);
        setHumaniseOn(get("humanise") === true);
        const len = get("length");
        if (len === "short" || len === "medium" || len === "long") setDefaultLength(len);
      }),
      apiJson<unknown>("/api/perf").then(({ ok, data }) => {
        if (ok && !cancelled()) setPerfInsights(activeRanking(parsePerf(data)));
      }),
    ]);
  }, []);

  function saveFeature<T>(key: FeatureKey, prev: T, next: T, set: (v: T) => void) {
    void runFeature(key, async () => {
      set(next);
      setError("");
      const { ok, data } = await apiJson("/api/features", { method: "PATCH", body: { [key]: next } });
      if (!ok) {
        set(prev);
        setError(errorText(data, "Could not save workspace setting."));
      }
    });
  }

  async function getAngles(e: React.FormEvent) {
    e.preventDefault();
    const res = await run("angles", async () => {
      setAngles([]);
      setResults([]);
      setPicked("");
      setIdeasPath("");
      return apiJson("/api/ideas", { body: { topic } });
    });
    if (!res) return;
    const { ok, data } = res;
    if (!ok) return setError(errorText(data, "Something went wrong."));
    setAngles((data.angles as Angle[]) ?? []);
    setDate(str(data.date, ""));
    setUsedTopic(str(data.topic, topic.trim()));
    setIdeasPath(str(data.path, ""));
  }

  function recordCarouselPick(angle: Angle) {
    setPicked(angle.title);
    const slug = extractIdeaSlug(ideasPath);
    if (!date || !slug) return;
    void apiJson("/api/pick", { body: { date, slug, angleTitle: angle.title, draft: false }, keepalive: true });
  }

  async function draft(angle: Angle) {
    if (angle.format === "carousel") return;
    const res = await run("draft", async () => {
      setResults([]);
      setPicked(angle.title);
      const slug = extractIdeaSlug(ideasPath);
      const first = await apiJson("/api/pick", { body: { date, slug, angleTitle: angle.title, draft: true } });
      if (first.status !== 404 && !(first.ok && normalizeDraftResults(first.data) === null)) return first;
      return apiJson("/api/draft", { body: { date, topic: usedTopic, angle: angle.title } });
    });
    if (!res) return;
    if (!res.ok) return setError(errorText(res.data, "Something went wrong."));
    const normalized = normalizeDraftResults(res.data);
    if (!normalized) return setError("Draft response was empty.");
    setResults(normalized);
  }

  const activeStage = results.length > 0 ? 3 : angles.length > 0 ? 2 : 1;

  function jumpToSection(id: string) {
    const prefersReduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(id)?.scrollIntoView({ behavior: prefersReduced ? "auto" : "smooth", block: "start" });
  }

  const pipelineSteps = [
    { num: 1, label: "1. Topic", targetId: "step1", enabled: true },
    { num: 2, label: "2. Pick Angle", targetId: "step2", enabled: angles.length > 0 },
    { num: 3, label: "3. 3-Channel Drafts", targetId: "step3", enabled: results.length > 0 },
  ] as const;

  return (
    <div className="mt-6 flex flex-col gap-8">
      <nav aria-label="Daily pipeline" className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface px-4 py-3">
        {pipelineSteps.map((step, index) => {
          const isActive = activeStage === step.num;
          return (
            <div key={step.num} className="flex items-center gap-2">
              {index > 0 && (
                <span aria-hidden="true" className="text-xs text-muted">
                  →
                </span>
              )}
              <button
                type="button"
                disabled={!step.enabled}
                onClick={() => jumpToSection(step.targetId)}
                aria-current={isActive ? "step" : undefined}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring ${
                  isActive
                    ? "border-accent/60 bg-accent-soft text-foreground"
                    : activeStage > step.num
                      ? "border-success-border bg-success-bg text-success-text hover:opacity-90"
                      : step.enabled
                        ? "border-border-strong bg-background text-foreground hover:border-accent/50"
                        : "cursor-not-allowed border-transparent bg-transparent text-muted opacity-70"
                }`}
              >
                {step.label}
              </button>
            </div>
          );
        })}
      </nav>

      {perfInsights && (
        <Card as="section" aria-labelledby="whats-working" pad="p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="whats-working" className="text-sm font-semibold text-foreground">
              What&apos;s Working
            </h2>
            <span className="text-xs text-muted">Based on {perfInsights.loggedCount} logged posts</span>
          </div>
          <ul className="mt-3 flex flex-col gap-2">
            {perfInsights.ranked.slice(0, 5).map((item, idx) => (
              <li
                key={`${item.topic}-${item.format}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background/70 px-3.5 py-2.5 text-sm"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-foreground">{item.topic}</span>
                    <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs text-muted">{item.format}</span>
                  </div>
                  {item.reason && <p className="mt-0.5 text-xs text-muted">{item.reason}</p>}
                </div>
                {item.topic && (
                  <Button type="button" variant="surface-36-xs" onClick={() => setTopic(item.topic.slice(0, 300))}>
                    Use topic
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card as="section" aria-labelledby="step1" pad="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="step1" className={H2}>
            Step 1. Your topic
          </h2>
          {trendModeOn === false && <span className="text-xs text-muted">Trend mode off — angles come from your topic only</span>}
        </div>

        <form onSubmit={getAngles} className="mt-4 flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Field id="topic" label="What do you want to post about?" look="inline">
              <TextArea
                look="area-lg"
                id="topic"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                maxLength={300}
                rows={3}
                placeholder="e.g. Why most onboarding checklists fail in week two..."
              />
            </Field>
            <p className="text-xs text-muted">{topic.length} of 300 characters</p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4">
            <div className="flex flex-wrap items-center gap-4">
              <Switch
                id="ws-trend-mode"
                on={trendModeOn}
                label="Trend mode"
                disabled={savingFeature !== "" || trendModeOn === null}
                onToggle={() => saveFeature("trend_mode", trendModeOn, !(trendModeOn === true), setTrendModeOn)}
              />
              <Switch
                id="ws-humanise"
                on={humaniseOn}
                label="Humanise"
                disabled={savingFeature !== "" || humaniseOn === null}
                onToggle={() => saveFeature("humanise", humaniseOn, !(humaniseOn === true), setHumaniseOn)}
              />
              <div className="flex items-center gap-2">
                <Field id="ws-length" label="Length" look="inline-xs">
                  <Select
                    look="select-xs"
                    id="ws-length"
                    value={defaultLength}
                    disabled={savingFeature !== "" || !featuresLoaded}
                    onChange={(e) => saveFeature("length", defaultLength, e.target.value as PostLength, setDefaultLength)}
                  >
                    <option value="short">Short</option>
                    <option value="medium">Medium</option>
                    <option value="long">Long</option>
                  </Select>
                </Field>
              </div>
            </div>

            <Button type="submit" variant="primary" disabled={busy !== "" || topic.trim() === ""}>
              {busy === "angles" ? "Getting angles..." : "Get angles"}
            </Button>
          </div>
        </form>
      </Card>

      <Alert mode="live">{error}</Alert>

      {angles.length > 0 && (
        <section aria-labelledby="step2">
          <h2 id="step2" className={H2}>
            Step 2. Pick an angle
          </h2>
          <ul className="mt-3 flex flex-col gap-4">
            {angles.map((a) => {
              const isCarousel = a.format === "carousel";
              return (
                <Card as="li" key={a.title} pad="p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-medium text-foreground">{a.title}</h3>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                        isCarousel ? "border-accent/50 bg-accent-soft text-accent-text" : "border-border bg-background text-muted"
                      }`}
                    >
                      {a.format}
                    </span>
                  </div>
                  {a.why_it_could_travel && <p className="mt-1.5 text-sm text-muted">{a.why_it_could_travel}</p>}
                  <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-muted">Opening lines to try</p>
                  <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-sm text-foreground">
                    {a.hooks.map((h) => (
                      <li key={h}>{h}</li>
                    ))}
                  </ol>
                  <div className="mt-4">
                    {isCarousel ? (
                      <Link
                        href={buildCarouselHref({ date, topic: usedTopic, angle: a.title })}
                        onClick={() => recordCarouselPick(a)}
                        className="inline-flex min-h-[40px] items-center rounded-lg bg-accent px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                      >
                        Open in Carousel Studio
                      </Link>
                    ) : (
                      <Button type="button" variant="secondary" onClick={() => draft(a)} disabled={busy !== ""}>
                        {busy === "draft" && picked === a.title ? "Drafting..." : "Draft this angle"}
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </ul>
        </section>
      )}

      {results.length > 0 && (
        <section aria-labelledby="step3">
          <h2 id="step3" className={H2}>
            Step 3. Your drafts
          </h2>
          <p className="mt-1 text-sm text-muted">Saved on this computer. Nothing is posted anywhere.</p>
          <ul className="mt-3 flex flex-col gap-4">
            {results.map((r) => (
              <ResultCard key={r.platform} r={r} date={date} usedTopic={usedTopic} picked={picked} defaultLength={defaultLength} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
