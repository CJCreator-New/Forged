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

export default function DailyFlow() {
  const [trendModeOn, setTrendModeOn] = useState<boolean | null>(null);
  const [defaultLength, setDefaultLength] = useState<PostLength>("medium");
  const [perfInsights, setPerfInsights] = useState<PerfInsights | null>(null);

  const [topic, setTopic] = useState("");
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

  return (
    <div className="mt-4 flex flex-col gap-10">
      {trendModeOn === false && (
        <p className="text-sm text-neutral-500">
          Trend mode is off. Angles come from your topic only, not from live trends.
        </p>
      )}
      {trendModeOn === true && (
        <p className="text-sm text-neutral-600">
          Trend mode is on.
        </p>
      )}

      {perfInsights && (
        <section
          aria-labelledby="whats-working"
          className="rounded-md border border-neutral-200 bg-neutral-50 p-4"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="whats-working" className="text-sm font-semibold text-neutral-900">
              What&apos;s Working
            </h2>
            <span className="text-xs text-neutral-500">
              Based on {perfInsights.loggedCount} logged posts
            </span>
          </div>
          <ul className="mt-2.5 flex flex-col gap-2">
            {perfInsights.ranked.slice(0, 5).map((item, idx) => (
              <li
                key={`${item.topic}-${item.format}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-neutral-200 bg-white px-3 py-2 text-sm"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-neutral-900">{item.topic}</span>
                    <span className="rounded-full border bg-neutral-50 px-2 py-0.5 text-xs text-neutral-700">
                      {item.format}
                    </span>
                  </div>
                  {item.reason && (
                    <p className="mt-0.5 text-xs text-neutral-600">{item.reason}</p>
                  )}
                </div>
                {item.topic && (
                  <button
                    type="button"
                    onClick={() => setTopic(item.topic.slice(0, 300))}
                    className="rounded-md border px-2.5 py-1 text-xs font-medium hover:bg-neutral-100"
                  >
                    Use topic
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="step1">
        <h2 id="step1" className="text-lg font-semibold">
          Step 1. Your topic
        </h2>
        <form onSubmit={getAngles} className="mt-3 flex flex-col gap-3">
          <label htmlFor="topic" className="text-sm font-medium">
            What do you want to post about?
          </label>
          <textarea
            id="topic"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            maxLength={300}
            rows={3}
            className="w-full rounded-md border p-3 text-base"
          />
          <p className="text-xs text-neutral-500">{topic.length} of 300 characters</p>
          <div>
            <button
              type="submit"
              disabled={busy !== "" || topic.trim() === ""}
              className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {busy === "angles" ? "Getting angles..." : "Get angles"}
            </button>
          </div>
        </form>
      </section>

      <div role="alert" aria-live="assertive">
        {error && <p className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      </div>

      {angles.length > 0 && (
        <section aria-labelledby="step2">
          <h2 id="step2" className="text-lg font-semibold">
            Step 2. Pick an angle
          </h2>
          <ul className="mt-3 flex flex-col gap-4">
            {angles.map((a) => {
              const isCarousel = a.format === "carousel";
              return (
                <li key={a.title} className="rounded-md border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-medium">{a.title}</h3>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        isCarousel
                          ? "border border-neutral-900 bg-neutral-900 text-white"
                          : "border bg-neutral-50 text-neutral-700"
                      }`}
                    >
                      {a.format}
                    </span>
                  </div>
                  {a.why_it_could_travel && (
                    <p className="mt-1.5 text-sm text-neutral-600">{a.why_it_could_travel}</p>
                  )}
                  <p className="mt-2 text-sm font-medium text-neutral-700">Opening lines to try</p>
                  <ol className="mt-1 list-decimal pl-5 text-sm text-neutral-700">
                    {a.hooks.map((h) => (
                      <li key={h}>{h}</li>
                    ))}
                  </ol>
                  <div className="mt-3">
                    {isCarousel ? (
                      <Link
                        href={buildCarouselHref({ date, topic: usedTopic, angle: a.title })}
                        onClick={() => recordCarouselPick(a)}
                        className="inline-flex items-center rounded-md bg-neutral-900 px-3 py-2 text-sm font-medium text-white hover:bg-neutral-800"
                      >
                        Open in Carousel Studio
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => draft(a)}
                        disabled={busy !== ""}
                        className="rounded-md border px-3 py-2 text-sm font-medium hover:bg-neutral-100 disabled:opacity-50"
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
          <h2 id="step3" className="text-lg font-semibold">
            Step 3. Your drafts
          </h2>
          <p className="mt-1 text-sm text-neutral-600">Saved on this computer. Nothing is posted anywhere.</p>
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
