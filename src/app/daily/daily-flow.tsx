"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import ResultCard from "./result-card";
import {
  buildCarouselHref,
  extractIdeaSlug,
  normalizeDraftResults,
  parsePerfInsights,
  type DraftResult,
  type PerfInsights,
  type PostLength,
} from "./helpers";

type Angle = { title: string; hooks: string[]; format: string; why_it_could_travel: string };
type FeatureRow = { key: string; currentValue: unknown };

async function postJson(
  url: string,
  body: unknown,
  keepalive = false,
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      ...(keepalive ? { keepalive: true } : {}),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: "Could not reach the app. Is it still running?" } };
  }
}

export default function DailyFlow({ initialTopic = "" }: { initialTopic?: string }) {
  const [trendModeOn, setTrendModeOn] = useState<boolean | null>(null);
  const [humaniseOn, setHumaniseOn] = useState<boolean | null>(null);
  const [defaultLength, setDefaultLength] = useState<PostLength>("medium");
  const [savingFeature, setSavingFeature] = useState<"" | "trend_mode" | "humanise" | "length">("");
  const [perfInsights, setPerfInsights] = useState<PerfInsights | null>(null);

  const [topic, setTopic] = useState(initialTopic);
  const [date, setDate] = useState("");
  const [usedTopic, setUsedTopic] = useState("");
  const [ideasPath, setIdeasPath] = useState("");
  const [angles, setAngles] = useState<Angle[]>([]);
  const [results, setResults] = useState<DraftResult[]>([]);
  const [busy, setBusy] = useState<"" | "angles" | "draft">("");
  const [error, setError] = useState("");
  const [picked, setPicked] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function loadFeatures() {
      try {
        const res = await fetch("/api/features");
        if (!res.ok) return;
        const rows = (await res.json()) as unknown;
        if (!Array.isArray(rows) || cancelled) return;
        const typed = rows as FeatureRow[];
        const get = (k: string) => typed.find((r) => r.key === k)?.currentValue;
        setTrendModeOn(get("trend_mode") === true);
        setHumaniseOn(get("humanise") === true);
        const len = get("length");
        if (len === "short" || len === "medium" || len === "long") {
          setDefaultLength(len);
        }
      } catch {
        // Ignore feature hydration failure; page stays usable with defaults.
      }
    }

    async function loadPerf() {
      try {
        const perfRes = await fetch("/api/perf");
        if (!perfRes.ok || cancelled) return;
        const perfJson = (await perfRes.json()) as unknown;
        if (cancelled) return;
        setPerfInsights(parsePerfInsights(perfJson));
      } catch {
        // Fail silently if /api/perf is unavailable or disabled.
      }
    }

    void Promise.all([loadFeatures(), loadPerf()]);
    return () => {
      cancelled = true;
    };
  }, []);

  async function patchFeature(
    key: "trend_mode" | "humanise" | "length",
    patch: Record<string, unknown>,
    rollback: () => void,
  ) {
    setError("");
    setSavingFeature(key);
    try {
      const res = await fetch("/api/features", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        rollback();
        setError(typeof data.error === "string" ? data.error : "Could not save workspace setting.");
      }
    } catch {
      rollback();
      setError("Could not reach the app. Is it still running?");
    } finally {
      setSavingFeature("");
    }
  }

  function handleToggleTrendMode() {
    if (savingFeature !== "") return;
    const prev = trendModeOn;
    const next = !(trendModeOn === true);
    setTrendModeOn(next);
    void patchFeature("trend_mode", { trend_mode: next }, () => setTrendModeOn(prev));
  }

  function handleToggleHumanise() {
    if (savingFeature !== "") return;
    const prev = humaniseOn;
    const next = !(humaniseOn === true);
    setHumaniseOn(next);
    void patchFeature("humanise", { humanise: next }, () => setHumaniseOn(prev));
  }

  function handleLengthChange(next: PostLength) {
    if (savingFeature !== "") return;
    const prev = defaultLength;
    setDefaultLength(next);
    void patchFeature("length", { length: next }, () => setDefaultLength(prev));
  }

  async function getAngles(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError("");
    setAngles([]);
    setResults([]);
    setPicked("");
    setIdeasPath("");
    setBusy("angles");
    const { ok, data } = await postJson("/api/ideas", { topic });
    setBusy("");
    if (!ok) {
      setError(typeof data.error === "string" ? data.error : "Something went wrong.");
      return;
    }
    setAngles((data.angles as Angle[]) ?? []);
    setDate(typeof data.date === "string" ? data.date : "");
    setUsedTopic(typeof data.topic === "string" ? data.topic : topic.trim());
    setIdeasPath(typeof data.path === "string" ? data.path : "");
  }

  function recordCarouselPick(angle: Angle) {
    setPicked(angle.title);
    const slug = extractIdeaSlug(ideasPath);
    if (!date || !slug) return;
    void postJson(
      "/api/pick",
      { date, slug, angleTitle: angle.title, draft: false },
      true,
    );
  }

  async function draft(angle: Angle) {
    if (busy || angle.format === "carousel") return;
    setError("");
    setResults([]);
    setPicked(angle.title);
    setBusy("draft");

    const slug = extractIdeaSlug(ideasPath);
    let res = await postJson("/api/pick", {
      date,
      slug,
      angleTitle: angle.title,
      draft: true,
    });

    if (res.status === 404 || (res.ok && normalizeDraftResults(res.data) === null)) {
      res = await postJson("/api/draft", { date, topic: usedTopic, angle: angle.title });
    }

    setBusy("");
    if (!res.ok) {
      setError(typeof res.data.error === "string" ? res.data.error : "Something went wrong.");
      return;
    }
    const normalized = normalizeDraftResults(res.data);
    if (!normalized) {
      setError("Draft response was empty.");
      return;
    }
    setResults(normalized);
  }

  const activeStage = results.length > 0 ? 3 : angles.length > 0 ? 2 : 1;

  function jumpToSection(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const pipelineSteps = [
    { num: 1, label: "1. Topic", targetId: "step1", enabled: true },
    { num: 2, label: "2. Pick Angle", targetId: "step2", enabled: angles.length > 0 },
    { num: 3, label: "3. 3-Channel Drafts", targetId: "step3", enabled: results.length > 0 },
  ] as const;

  return (
    <div className="mt-6 flex flex-col gap-8">
      {/* 3-step pipeline header */}
      <nav
        aria-label="Daily pipeline"
        className="flex flex-wrap items-center gap-2 rounded-xl border border-[#1E293B] bg-[#131A26] px-4 py-3"
      >
        {pipelineSteps.map((step, index) => {
          const isActive = activeStage === step.num;
          const isCompleted = activeStage > step.num;
          return (
            <div key={step.num} className="flex items-center gap-2">
              {index > 0 && (
                <span aria-hidden="true" className="text-xs text-[#64748B]">
                  →
                </span>
              )}
              <button
                type="button"
                disabled={!step.enabled}
                onClick={() => jumpToSection(step.targetId)}
                aria-current={isActive ? "step" : undefined}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#818CF8] ${
                  isActive
                    ? "border-[#6366F1]/60 bg-[#6366F1]/15 text-[#E2E8F0]"
                    : isCompleted
                      ? "border-[#10B981]/30 bg-[#10B981]/10 text-[#34D399] hover:bg-[#10B981]/15"
                      : step.enabled
                        ? "border-[#1E293B] bg-[#0B0F17] text-[#E2E8F0] hover:border-[#6366F1]/50"
                        : "cursor-not-allowed border-transparent bg-transparent text-[#64748B]"
                }`}
              >
                {step.label}
              </button>
            </div>
          );
        })}
      </nav>

      {perfInsights && (
        <section
          aria-labelledby="whats-working"
          className="rounded-xl border border-[#1E293B] bg-[#131A26] p-5"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="whats-working" className="text-sm font-semibold text-[#E2E8F0]">
              What&apos;s Working
            </h2>
            <span className="text-xs text-[#94A3B8]">
              Based on {perfInsights.loggedCount} logged posts
            </span>
          </div>
          <ul className="mt-3 flex flex-col gap-2">
            {perfInsights.ranked.slice(0, 5).map((item, idx) => (
              <li
                key={`${item.topic}-${item.format}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1E293B] bg-[#0B0F17]/70 px-3.5 py-2.5 text-sm"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-[#E2E8F0]">{item.topic}</span>
                    <span className="rounded-full border border-[#1E293B] bg-[#131A26] px-2.5 py-0.5 text-xs text-[#94A3B8]">
                      {item.format}
                    </span>
                  </div>
                  {item.reason && (
                    <p className="mt-0.5 text-xs text-[#94A3B8]">{item.reason}</p>
                  )}
                </div>
                {item.topic && (
                  <button
                    type="button"
                    onClick={() => setTopic(item.topic.slice(0, 300))}
                    className="rounded-lg border border-[#1E293B] bg-[#131A26] px-2.5 py-1 text-xs font-medium text-[#E2E8F0] transition-colors hover:border-[#6366F1]/60 hover:bg-[#1E293B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#818CF8]"
                  >
                    Use topic
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section
        aria-labelledby="step1"
        className="rounded-xl border border-[#1E293B] bg-[#131A26] p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="step1" className="text-lg font-semibold text-[#E2E8F0]">
            Step 1. Your topic
          </h2>
          {trendModeOn === false && (
            <span className="text-xs text-[#94A3B8]">
              Trend mode off — angles come from your topic only
            </span>
          )}
        </div>

        <form onSubmit={getAngles} className="mt-4 flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="topic" className="text-sm font-medium text-[#E2E8F0]">
              What do you want to post about?
            </label>
            <textarea
              id="topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              maxLength={300}
              rows={3}
              placeholder="e.g. Why most onboarding checklists fail in week two..."
              className="w-full rounded-lg border border-[#1E293B] bg-[#0B0F17] p-3 text-base text-[#E2E8F0] placeholder:text-[#64748B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#818CF8]"
            />
            <p className="text-xs text-[#94A3B8]">{topic.length} of 300 characters</p>
          </div>

          {/* Inline workspace controls + Submit */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#1E293B] pt-4">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  role="switch"
                  id="ws-trend-mode"
                  aria-checked={trendModeOn === true}
                  disabled={savingFeature !== "" || trendModeOn === null}
                  onClick={handleToggleTrendMode}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#818CF8] disabled:cursor-not-allowed disabled:opacity-50 ${
                    trendModeOn === true
                      ? "border-[#6366F1] bg-[#6366F1]"
                      : "border-[#334155] bg-[#0B0F17]"
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      trendModeOn === true ? "translate-x-4" : "translate-x-0.5"
                    }`}
                  />
                </button>
                <label htmlFor="ws-trend-mode" className="cursor-pointer text-xs font-medium text-[#E2E8F0]">
                  Trend mode
                </label>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  role="switch"
                  id="ws-humanise"
                  aria-checked={humaniseOn === true}
                  disabled={savingFeature !== "" || humaniseOn === null}
                  onClick={handleToggleHumanise}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#818CF8] disabled:cursor-not-allowed disabled:opacity-50 ${
                    humaniseOn === true
                      ? "border-[#6366F1] bg-[#6366F1]"
                      : "border-[#334155] bg-[#0B0F17]"
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      humaniseOn === true ? "translate-x-4" : "translate-x-0.5"
                    }`}
                  />
                </button>
                <label htmlFor="ws-humanise" className="cursor-pointer text-xs font-medium text-[#E2E8F0]">
                  Humanise
                </label>
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="ws-length" className="text-xs font-medium text-[#94A3B8]">
                  Length
                </label>
                <select
                  id="ws-length"
                  value={defaultLength}
                  disabled={savingFeature !== ""}
                  onChange={(e) => handleLengthChange(e.target.value as PostLength)}
                  className="rounded-lg border border-[#1E293B] bg-[#0B0F17] px-2.5 py-1 text-xs font-medium text-[#E2E8F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#818CF8] disabled:opacity-50"
                >
                  <option value="short">Short</option>
                  <option value="medium">Medium</option>
                  <option value="long">Long</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy !== "" || topic.trim() === ""}
              className="rounded-lg bg-[#6366F1] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#4F46E5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#818CF8] disabled:opacity-50"
            >
              {busy === "angles" ? "Getting angles..." : "Get angles"}
            </button>
          </div>
        </form>
      </section>

      <div role="alert" aria-live="assertive">
        {error && (
          <p className="rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 p-3 text-sm text-[#FCA5A5]">
            {error}
          </p>
        )}
      </div>

      {angles.length > 0 && (
        <section aria-labelledby="step2">
          <h2 id="step2" className="text-lg font-semibold text-[#E2E8F0]">
            Step 2. Pick an angle
          </h2>
          <ul className="mt-3 flex flex-col gap-4">
            {angles.map((a) => {
              const isCarousel = a.format === "carousel";
              return (
                <li
                  key={a.title}
                  className="rounded-xl border border-[#1E293B] bg-[#131A26] p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-medium text-[#E2E8F0]">{a.title}</h3>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                        isCarousel
                          ? "border-[#6366F1]/50 bg-[#6366F1]/15 text-[#A5B4FC]"
                          : "border-[#1E293B] bg-[#0B0F17] text-[#94A3B8]"
                      }`}
                    >
                      {a.format}
                    </span>
                  </div>
                  {a.why_it_could_travel && (
                    <p className="mt-1.5 text-sm text-[#94A3B8]">{a.why_it_could_travel}</p>
                  )}
                  <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-[#94A3B8]">
                    Opening lines to try
                  </p>
                  <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-sm text-[#E2E8F0]">
                    {a.hooks.map((h) => (
                      <li key={h}>{h}</li>
                    ))}
                  </ol>
                  <div className="mt-4">
                    {isCarousel ? (
                      <Link
                        href={buildCarouselHref({ date, topic: usedTopic, angle: a.title })}
                        onClick={() => recordCarouselPick(a)}
                        className="inline-flex items-center rounded-lg bg-[#6366F1] px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#4F46E5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#818CF8]"
                      >
                        Open in Carousel Studio
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => draft(a)}
                        disabled={busy !== ""}
                        className="rounded-lg border border-[#1E293B] bg-[#0B0F17] px-3.5 py-2 text-sm font-medium text-[#E2E8F0] transition-colors hover:border-[#6366F1]/60 hover:bg-[#1E293B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#818CF8] disabled:opacity-50"
                      >
                        {busy === "draft" && picked === a.title ? "Drafting..." : "Draft this angle"}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {results.length > 0 && (
        <section aria-labelledby="step3">
          <h2 id="step3" className="text-lg font-semibold text-[#E2E8F0]">
            Step 3. Your drafts
          </h2>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Saved on this computer. Nothing is posted anywhere.
          </p>
          <ul className="mt-3 flex flex-col gap-4">
            {results.map((r) => (
              <ResultCard
                key={r.platform}
                r={r}
                date={date}
                usedTopic={usedTopic}
                picked={picked}
                defaultLength={defaultLength}
              />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
