"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CHANNELS,
  formatDayHeading,
  getCurrentIsoWeek,
  getWeekDates,
  isValidIsoWeek,
  shiftIsoWeek,
  type Channel,
  type PostFormat,
  type PostLength,
  type WeekDayState,
  type WeekPostEntry,
  type WeekState,
} from "./helpers";
import PerfPanel, { type PerfPostOption } from "./perf-panel";
import WeekPostCard from "./post-card";

function strField(data: Record<string, unknown> | undefined, key: string): string {
  const val = data?.[key];
  return typeof val === "string" ? val : "";
}

function keyPointsField(data: Record<string, unknown> | undefined): string {
  const val = data?.key_points;
  if (Array.isArray(val)) return val.filter((v): v is string => typeof v === "string").join("\n");
  return typeof val === "string" ? val : "";
}

export default function WeekFlow() {
  const [week, setWeek] = useState<string>("");
  const [weekInput, setWeekInput] = useState<string>("");

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const current = getCurrentIsoWeek();
      setWeek(current);
      setWeekInput(current);
    });
    return () => cancelAnimationFrame(id);
  }, []);
  const [savedWeeks, setSavedWeeks] = useState<string[]>([]);
  const [weekState, setWeekState] = useState<WeekState | null>(null);

  // Campaign brief form state
  const [goal, setGoal] = useState("");
  const [audience, setAudience] = useState("");
  const [topic, setTopic] = useState("");
  const [angle, setAngle] = useState("");
  const [keyPoints, setKeyPoints] = useState("");
  const [cta, setCta] = useState("");
  const [link, setLink] = useState("");
  const [format, setFormat] = useState<PostFormat>("text");
  const [length, setLength] = useState<PostLength>("medium");
  const [reviewRequired, setReviewRequired] = useState(false);

  // Editable pillar.md state
  const [pillarText, setPillarText] = useState("");

  const [busy, setBusy] = useState<"" | "load" | "all" | "pillar" | "posts" | "save-pillar" | "zip">("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [perfSyncTrigger, setPerfSyncTrigger] = useState(0);

  const loadSavedWeeks = useCallback(async () => {
    try {
      const res = await fetch("/api/week");
      if (!res.ok) return;
      const data = (await res.json().catch(() => ({}))) as { weeks?: unknown };
      if (Array.isArray(data.weeks)) {
        setSavedWeeks(data.weeks.filter((w): w is string => typeof w === "string"));
      }
    } catch {
      // Non-critical
    }
  }, []);

  const loadWeek = useCallback(async (targetWeek: string) => {
    if (!isValidIsoWeek(targetWeek)) {
      setError("Week must be in YYYY-Www format (for example 2026-W48).");
      return;
    }
    setError("");
    setStatus("");
    setBusy("load");
    try {
      const res = await fetch(`/api/week?week=${encodeURIComponent(targetWeek)}`);
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      setBusy("");
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Could not load week.");
        return;
      }
      const state = data as unknown as WeekState;
      setWeekState(state);
      setPillarText(state.pillar?.body?.trim() ?? "");

      const bData = state.brief?.data;
      if (bData) {
        setGoal(strField(bData, "goal"));
        setAudience(strField(bData, "audience"));
        setTopic(strField(bData, "topic"));
        setAngle(strField(bData, "angle"));
        setKeyPoints(keyPointsField(bData));
        setCta(strField(bData, "cta"));
        setLink(strField(bData, "link"));
        setFormat(bData.format === "carousel" ? "carousel" : "text");
        setReviewRequired(bData.review_required === true);
      } else {
        setGoal("");
        setAudience("");
        setTopic("");
        setAngle("");
        setKeyPoints("");
        setCta("");
        setLink("");
        setFormat("text");
        setReviewRequired(false);
      }
    } catch {
      setBusy("");
      setError("Could not reach the app. Is it still running?");
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [weeksRes, stateRes] = await Promise.all([
          fetch("/api/week"),
          isValidIsoWeek(week) ? fetch(`/api/week?week=${encodeURIComponent(week)}`) : Promise.resolve(null),
        ]);
        if (cancelled) return;

        if (weeksRes.ok) {
          const weeksData = (await weeksRes.json().catch(() => ({}))) as { weeks?: unknown };
          if (!cancelled && Array.isArray(weeksData.weeks)) {
            setSavedWeeks(weeksData.weeks.filter((w): w is string => typeof w === "string"));
          }
        }

        if (stateRes) {
          const data = (await stateRes.json().catch(() => ({}))) as Record<string, unknown>;
          if (cancelled) return;
          if (!stateRes.ok) {
            setError(typeof data.error === "string" ? data.error : "Could not load week.");
            return;
          }
          const state = data as unknown as WeekState;
          setError("");
          setStatus("");
          setWeekState(state);
          setPillarText(state.pillar?.body?.trim() ?? "");

          const bData = state.brief?.data;
          if (bData) {
            setGoal(strField(bData, "goal"));
            setAudience(strField(bData, "audience"));
            setTopic(strField(bData, "topic"));
            setAngle(strField(bData, "angle"));
            setKeyPoints(keyPointsField(bData));
            setCta(strField(bData, "cta"));
            setLink(strField(bData, "link"));
            setFormat(bData.format === "carousel" ? "carousel" : "text");
            setReviewRequired(bData.review_required === true);
          } else {
            setGoal("");
            setAudience("");
            setTopic("");
            setAngle("");
            setKeyPoints("");
            setCta("");
            setLink("");
            setFormat("text");
            setReviewRequired(false);
          }
        }
      } catch {
        if (!cancelled) setError("Could not reach the app. Is it still running?");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [week]);

  function selectWeek(nextWeek: string) {
    setWeekInput(nextWeek);
    if (isValidIsoWeek(nextWeek)) {
      setWeek(nextWeek);
    }
  }

  function handleWeekSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = weekInput.trim();
    if (!isValidIsoWeek(trimmed)) {
      setError("Week must be in YYYY-Www format (for example 2026-W48).");
      return;
    }
    if (trimmed === week) {
      void loadWeek(trimmed);
    } else {
      setWeek(trimmed);
    }
  }

  async function runGenerate(action: "all" | "pillar" | "posts") {
    if (busy) return;
    if (action !== "posts" && goal.trim() === "") {
      setError("Please enter a campaign goal.");
      return;
    }
    setError("");
    setStatus("");
    setBusy(action);

    const briefPayload = {
      goal: goal.trim(),
      ...(audience.trim() ? { audience: audience.trim() } : {}),
      ...(topic.trim() ? { topic: topic.trim() } : {}),
      ...(angle.trim() ? { angle: angle.trim() } : {}),
      ...(keyPoints.trim()
        ? {
            key_points: keyPoints
              .split("\n")
              .map((l) => l.trim())
              .filter(Boolean),
          }
        : {}),
      ...(cta.trim() ? { cta: cta.trim() } : {}),
      ...(link.trim() ? { link: link.trim() } : {}),
      format,
      review_required: reviewRequired,
    };

    try {
      const res = await fetch("/api/week", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          week,
          action,
          ...(action !== "posts" ? { brief: briefPayload } : {}),
          format,
          length,
          reviewRequired,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      setBusy("");
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Generation failed.");
        return;
      }
      await loadSavedWeeks();
      await loadWeek(week);
      setPerfSyncTrigger((n) => n + 1);
      setStatus(
        action === "pillar"
          ? "Pillar draft generated and saved to pillar.md."
          : action === "posts"
            ? "21 posts generated from pillar.md."
            : "Pillar draft and 21 posts generated.",
      );
    } catch {
      setBusy("");
      setError("Could not reach the app. Is it still running?");
    }
  }

  async function handleSavePillar(e: React.FormEvent) {
    e.preventDefault();
    if (busy || pillarText.trim() === "") return;
    setError("");
    setStatus("");
    setBusy("save-pillar");
    try {
      const res = await fetch("/api/week", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ week, pillar: pillarText }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      setBusy("");
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Could not save pillar.md.");
        return;
      }
      setStatus("Saved pillar.md.");
      await loadWeek(week);
    } catch {
      setBusy("");
      setError("Could not reach the app.");
    }
  }

  async function handleExportZip() {
    if (busy) return;
    setError("");
    setStatus("");
    setBusy("zip");
    try {
      const res = await fetch(`/api/export/${encodeURIComponent(week)}`);
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        setBusy("");
        const reasons = Array.isArray(data.reasons)
          ? data.reasons.filter((r): r is string => typeof r === "string")
          : [];
        setError(
          reasons.length > 0
            ? reasons.join(" ")
            : typeof data.error === "string"
              ? data.error
              : "Could not export week ZIP.",
        );
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${week}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setBusy("");
      setStatus(`Downloaded ${week}.zip.`);
    } catch {
      setBusy("");
      setError("Could not reach the app.");
    }
  }

  function handlePostUpdated(date: string, channel: Channel, updated: WeekPostEntry) {
    setWeekState((prev) => {
      if (!prev) return prev;
      const existingDay = prev.days.find((d) => d.date === date);
      let nextDays: WeekDayState[];
      if (!existingDay) {
        nextDays = [...prev.days, { date, posts: [updated], decks: [] }].sort((a, b) =>
          a.date.localeCompare(b.date),
        );
      } else {
        nextDays = prev.days.map((d) => {
          if (d.date !== date) return d;
          const hasPost = d.posts.some((p) => p.platform === channel);
          const nextPosts = hasPost
            ? d.posts.map((p) => (p.platform === channel ? updated : p))
            : [...d.posts, updated];
          return { ...d, posts: nextPosts };
        });
      }
      return { ...prev, days: nextDays };
    });
  }

  const weekDates = useMemo(() => getWeekDates(week), [week]);

  const postLookup = useMemo(() => {
    const map = new Map<string, WeekPostEntry>();
    for (const day of weekState?.days ?? []) {
      for (const post of day.posts) {
        map.set(`${day.date}|${post.platform}`, post);
      }
    }
    return map;
  }, [weekState]);

  const totalPosts = useMemo(() => {
    let count = 0;
    for (const day of weekState?.days ?? []) {
      count += day.posts.length;
    }
    return count;
  }, [weekState]);

  const perfPostOptions: PerfPostOption[] = useMemo(() => {
    const opts: PerfPostOption[] = [];
    for (const day of weekState?.days ?? []) {
      for (const post of day.posts) {
        const id = typeof post.data.id === "string" ? post.data.id : `${day.date}-${post.platform}`;
        const postTopic = typeof post.data.topic === "string" ? post.data.topic : topic || "General";
        const postFormat: PostFormat = post.data.format === "carousel" ? "carousel" : "text";
        opts.push({
          id,
          date: day.date,
          label: `${day.date} · ${post.platform} (${postFormat})`,
          platform: post.platform,
          topic: postTopic,
          format: postFormat,
        });
      }
    }
    return opts;
  }, [weekState, topic]);

  return (
    <div className="mt-6 flex flex-col gap-8">
      {/* Week selector & Export ZIP */}
      <section aria-labelledby="week-select-heading" className="rounded-md border bg-white p-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <form onSubmit={handleWeekSubmit} className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-xs font-medium text-neutral-700">
              <span id="week-select-heading">ISO Week (YYYY-Www)</span>
              <input
                type="text"
                value={weekInput}
                onChange={(e) => setWeekInput(e.target.value)}
                placeholder="2026-W48"
                className="w-32 rounded-md border px-2.5 py-1.5 text-sm font-normal"
              />
            </label>
            <button
              type="submit"
              disabled={busy !== ""}
              className="rounded-md border px-3 py-1.5 text-sm font-medium hover:bg-neutral-100 disabled:opacity-50"
            >
              {busy === "load" ? "Loading..." : "Load"}
            </button>
            <button
              type="button"
              disabled={busy !== ""}
              onClick={() => selectWeek(shiftIsoWeek(week, -1))}
              className="rounded-md border px-2.5 py-1.5 text-sm hover:bg-neutral-100 disabled:opacity-50"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={busy !== ""}
              onClick={() => selectWeek(shiftIsoWeek(week, 1))}
              className="rounded-md border px-2.5 py-1.5 text-sm hover:bg-neutral-100 disabled:opacity-50"
            >
              Next
            </button>

            {savedWeeks.length > 0 && (
              <label className="flex flex-col gap-1 text-xs font-medium text-neutral-700">
                <span>Saved weeks</span>
                <select
                  value={savedWeeks.includes(week) ? week : ""}
                  onChange={(e) => {
                    if (e.target.value) selectWeek(e.target.value);
                  }}
                  className="rounded-md border bg-white px-2.5 py-1.5 text-sm font-normal"
                >
                  <option value="">Select saved...</option>
                  {savedWeeks.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </form>

          <div className="flex items-center gap-3">
            <span className="text-xs text-neutral-500">{totalPosts} / 21 posts</span>
            <button
              type="button"
              disabled={busy !== "" || totalPosts === 0}
              onClick={() => void handleExportZip()}
              className="rounded-md bg-neutral-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
            >
              {busy === "zip" ? "Exporting ZIP..." : "Export ZIP"}
            </button>
          </div>
        </div>
      </section>

      <div role="alert" aria-live="assertive">
        {error && (
          <p className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800">
            {error}
          </p>
        )}
        {status && !error && (
          <p className="rounded-md border border-neutral-200 bg-neutral-50 p-3 text-sm text-neutral-800">
            {status}
          </p>
        )}
      </div>

      {/* Performance Loop Banner & Insights */}
      <PerfPanel postOptions={perfPostOptions} syncTrigger={perfSyncTrigger} />

      {/* Campaign Brief Form */}
      <section aria-labelledby="brief-heading" className="rounded-md border bg-white p-4">
        <h2 id="brief-heading" className="text-lg font-semibold">
          Campaign brief ({week})
        </h2>
        <p className="mt-1 text-sm text-neutral-600">
          Generate a long-form pillar draft and adapt it into 7 days × 3 channels (21 posts).
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm font-medium md:col-span-2">
            <span>Campaign goal *</span>
            <input
              type="text"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="e.g. Help ops leaders spot where workflow automation fails in handoffs"
              className="rounded-md border px-3 py-2 text-sm font-normal"
            />
          </label>

          <label className="flex flex-col gap-1 text-sm font-medium">
            <span>Audience</span>
            <input
              type="text"
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
              placeholder="e.g. Ops managers, product leaders"
              className="rounded-md border px-3 py-2 text-sm font-normal"
            />
          </label>

          <label className="flex flex-col gap-1 text-sm font-medium">
            <span>Topic / theme</span>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. AI Ops"
              className="rounded-md border px-3 py-2 text-sm font-normal"
            />
          </label>

          <label className="flex flex-col gap-1 text-sm font-medium">
            <span>Angle</span>
            <input
              type="text"
              value={angle}
              onChange={(e) => setAngle(e.target.value)}
              placeholder="Optional core angle"
              className="rounded-md border px-3 py-2 text-sm font-normal"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-sm font-medium">
              <span>Format</span>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value === "carousel" ? "carousel" : "text")}
                className="rounded-md border bg-white px-3 py-2 text-sm font-normal"
              >
                <option value="text">Text</option>
                <option value="carousel">Carousel</option>
              </select>
            </label>

            <label className="flex flex-col gap-1 text-sm font-medium">
              <span>Length</span>
              <select
                value={length}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === "short" || v === "medium" || v === "long") setLength(v);
                }}
                className="rounded-md border bg-white px-3 py-2 text-sm font-normal"
              >
                <option value="short">Short</option>
                <option value="medium">Medium</option>
                <option value="long">Long</option>
              </select>
            </label>
          </div>

          <label className="flex flex-col gap-1 text-sm font-medium md:col-span-2">
            <span>Key points (one per line)</span>
            <textarea
              rows={3}
              value={keyPoints}
              onChange={(e) => setKeyPoints(e.target.value)}
              placeholder="- Most automation breaks at human handoffs&#10;- Measure exception rate before speed"
              className="rounded-md border p-2.5 text-sm font-normal"
            />
          </label>

          <label className="flex flex-col gap-1 text-sm font-medium">
            <span>CTA</span>
            <input
              type="text"
              value={cta}
              onChange={(e) => setCta(e.target.value)}
              placeholder="Optional closing question"
              className="rounded-md border px-3 py-2 text-sm font-normal"
            />
          </label>

          <label className="flex flex-col gap-1 text-sm font-medium">
            <span>Link</span>
            <input
              type="text"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="Optional reference URL"
              className="rounded-md border px-3 py-2 text-sm font-normal"
            />
          </label>
        </div>

        <label className="mt-3 inline-flex items-center gap-2 text-sm text-neutral-700">
          <input
            type="checkbox"
            checked={reviewRequired}
            onChange={(e) => setReviewRequired(e.target.checked)}
          />
          <span>Require manual review before export (healthcare / HR topics)</span>
        </label>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy !== "" || goal.trim() === ""}
            onClick={() => void runGenerate("all")}
            className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
          >
            {busy === "all" ? "Generating week..." : "Generate pillar & 21 posts"}
          </button>
          <button
            type="button"
            disabled={busy !== "" || goal.trim() === ""}
            onClick={() => void runGenerate("pillar")}
            className="rounded-md border px-3 py-2 text-sm font-medium hover:bg-neutral-100 disabled:opacity-50"
          >
            {busy === "pillar" ? "Generating pillar..." : "Generate pillar only"}
          </button>
          <button
            type="button"
            disabled={busy !== "" || pillarText.trim() === ""}
            onClick={() => void runGenerate("posts")}
            className="rounded-md border px-3 py-2 text-sm font-medium hover:bg-neutral-100 disabled:opacity-50"
          >
            {busy === "posts" ? "Generating posts..." : "Generate 21 posts from pillar"}
          </button>
        </div>
      </section>

      {/* Editable pillar.md */}
      <section aria-labelledby="pillar-heading" className="rounded-md border bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="pillar-heading" className="text-lg font-semibold">
              Pillar draft (pillar.md)
            </h2>
            <p className="text-xs text-neutral-500">
              {weekState?.pillar
                ? `Saved at content/${weekState.pillar.path}`
                : "No pillar.md saved for this week yet. Generate one above or write it below."}
            </p>
          </div>
          {typeof weekState?.pillar?.data?.model === "string" && (
            <span className="rounded-full border bg-neutral-50 px-2.5 py-0.5 text-xs text-neutral-600">
              {weekState.pillar.data.model}
            </span>
          )}
        </div>

        <form onSubmit={handleSavePillar} className="mt-3 flex flex-col gap-3">
          <textarea
            rows={8}
            value={pillarText}
            onChange={(e) => setPillarText(e.target.value)}
            placeholder="Your long-form pillar draft appears here..."
            className="w-full rounded-md border p-3 text-sm leading-relaxed"
          />
          <div>
            <button
              type="submit"
              disabled={busy !== "" || pillarText.trim() === ""}
              className="rounded-md border px-3.5 py-1.5 text-sm font-medium hover:bg-neutral-100 disabled:opacity-50"
            >
              {busy === "save-pillar" ? "Saving..." : "Save pillar.md"}
            </button>
          </div>
        </form>
      </section>

      {/* 7-day x 3-channel Grid */}
      <section aria-labelledby="grid-heading" className="flex flex-col gap-4">
        <div>
          <h2 id="grid-heading" className="text-lg font-semibold">
            7-day schedule ({week})
          </h2>
          <p className="text-sm text-neutral-600">
            LinkedIn, Instagram, and Facebook posts for each day of the week.
          </p>
        </div>

        <div className="flex flex-col gap-5">
          {weekDates.map((dateStr, idx) => (
            <div key={dateStr} className="rounded-md border bg-neutral-50/40 p-3">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-neutral-800">
                  Day {idx + 1} · {formatDayHeading(dateStr)} ({dateStr})
                </h3>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {CHANNELS.map((ch) => (
                  <WeekPostCard
                    key={`${dateStr}-${ch}`}
                    week={week}
                    date={dateStr}
                    channel={ch}
                    post={postLookup.get(`${dateStr}|${ch}`) ?? null}
                    onPostUpdated={handlePostUpdated}
                    onRefreshWeek={() => loadWeek(week)}
                    onRatingSaved={() => setPerfSyncTrigger((n) => n + 1)}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
