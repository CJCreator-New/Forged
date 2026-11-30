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

type WeekTab = "brief" | "pillar" | "schedule" | "performance";

const WEEK_TABS: Array<{ id: WeekTab; label: string }> = [
  { id: "brief", label: "Brief" },
  { id: "pillar", label: "Pillar" },
  { id: "schedule", label: "Schedule (21)" },
  { id: "performance", label: "Performance" },
];

const INPUT_CLASS =
  "min-h-[38px] rounded-lg border border-border-strong bg-background px-3 py-2 text-sm font-normal text-foreground placeholder:text-muted focus:border-focus-ring focus:outline-none focus:ring-2 focus:ring-focus-ring/40";

const SECONDARY_BTN_CLASS =
  "min-h-[38px] rounded-lg border border-border-strong bg-background px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50";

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
  const [activeTab, setActiveTab] = useState<WeekTab>("brief");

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

  async function handleSavePillar(e?: React.FormEvent) {
    e?.preventDefault();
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

  function handleTabKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) {
    let nextIndex = -1;
    if (e.key === "ArrowRight") nextIndex = (currentIndex + 1) % WEEK_TABS.length;
    else if (e.key === "ArrowLeft") nextIndex = (currentIndex - 1 + WEEK_TABS.length) % WEEK_TABS.length;
    else if (e.key === "Home") nextIndex = 0;
    else if (e.key === "End") nextIndex = WEEK_TABS.length - 1;
    if (nextIndex === -1) return;
    e.preventDefault();
    const nextTab = WEEK_TABS[nextIndex];
    setActiveTab(nextTab.id);
    document.getElementById(`tab-${nextTab.id}`)?.focus();
  }

  if (!week) {
    return (
      <p role="status" className="mt-6 text-sm text-muted">
        Loading week planner...
      </p>
    );
  }

  return (
    <div className="mt-6 flex flex-col gap-6">
      {/* Top Bar: Week Selector & Primary Actions */}
      <section
        aria-labelledby="week-select-heading"
        className="rounded-xl border border-border bg-surface p-4 shadow-sm"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <form onSubmit={handleWeekSubmit} className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-xs font-medium text-muted">
              <span id="week-select-heading">ISO Week (YYYY-Www)</span>
              <input
                type="text"
                value={weekInput}
                onChange={(e) => setWeekInput(e.target.value)}
                placeholder="2026-W48"
                className="min-h-[38px] w-32 rounded-lg border border-border-strong bg-background px-2.5 py-1.5 text-sm font-normal text-foreground placeholder:text-muted focus:border-focus-ring focus:outline-none focus:ring-2 focus:ring-focus-ring/40"
              />
            </label>
            <button
              type="submit"
              disabled={busy !== ""}
              className={SECONDARY_BTN_CLASS}
            >
              {busy === "load" ? "Loading..." : "Load"}
            </button>
            <button
              type="button"
              disabled={busy !== ""}
              onClick={() => selectWeek(shiftIsoWeek(week, -1))}
              className={SECONDARY_BTN_CLASS}
            >
              Prev
            </button>
            <button
              type="button"
              disabled={busy !== ""}
              onClick={() => selectWeek(shiftIsoWeek(week, 1))}
              className={SECONDARY_BTN_CLASS}
            >
              Next
            </button>

            {savedWeeks.length > 0 && (
              <label className="flex flex-col gap-1 text-xs font-medium text-muted">
                <span>Saved weeks</span>
                <select
                  value={savedWeeks.includes(week) ? week : ""}
                  onChange={(e) => {
                    if (e.target.value) selectWeek(e.target.value);
                  }}
                  className="min-h-[38px] rounded-lg border border-border-strong bg-background px-2.5 py-1.5 text-sm font-normal text-foreground focus:border-focus-ring focus:outline-none focus:ring-2 focus:ring-focus-ring/40"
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

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded-full border border-border bg-background px-2.5 py-1 text-xs font-medium text-muted">
              {totalPosts} / 21 posts
            </span>
            <button
              type="button"
              disabled={busy !== "" || goal.trim() === ""}
              onClick={() => void runGenerate("all")}
              className="min-h-[38px] rounded-lg bg-accent px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"
            >
              {busy === "all" ? "Generating..." : "Generate all"}
            </button>
            <button
              type="button"
              disabled={busy !== "" || pillarText.trim() === ""}
              onClick={() => void handleSavePillar()}
              className={SECONDARY_BTN_CLASS}
            >
              {busy === "save-pillar" ? "Saving..." : "Save"}
            </button>
            <button
              type="button"
              disabled={busy !== "" || totalPosts === 0}
              onClick={() => void handleExportZip()}
              className="min-h-[38px] rounded-lg bg-emerald-700 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"
            >
              {busy === "zip" ? "Exporting ZIP..." : "Export ZIP"}
            </button>
          </div>
        </div>
      </section>

      <div role="alert" aria-live="assertive">
        {error && (
          <p className="rounded-lg border border-danger-border bg-danger-bg p-3 text-sm text-danger-text">
            {error}
          </p>
        )}
      </div>
      <div role="status" aria-live="polite">
        {status && !error && (
          <p className="rounded-lg border border-success-border bg-success-bg p-3 text-sm text-success-text">
            {status}
          </p>
        )}
      </div>

      {/* Segmented Tab Bar */}
      <div className="flex items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Week planner sections"
          className="inline-flex flex-wrap gap-1 rounded-xl border border-border bg-surface p-1"
        >
          {WEEK_TABS.map((tab, idx) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`tab-${tab.id}`}
                role="tab"
                type="button"
                tabIndex={isActive ? 0 : -1}
                aria-selected={isActive}
                aria-controls={`panel-${tab.id}`}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[38px] rounded-lg px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring ${
                  isActive
                    ? "bg-accent text-white shadow-sm"
                    : "text-muted hover:bg-surface-elevated hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab 1: Campaign Brief Form */}
      {activeTab === "brief" && (
        <section
          id="panel-brief"
          role="tabpanel"
          aria-labelledby="tab-brief"
          className="rounded-xl border border-border bg-surface p-5"
        >
          <h2 id="brief-heading" className="text-lg font-semibold text-foreground">
            Campaign brief ({week})
          </h2>
          <p className="mt-1 text-sm text-muted">
            Generate a long-form pillar draft and adapt it into 7 days × 3 channels (21 posts).
          </p>

          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-sm font-medium text-foreground md:col-span-2">
              <span>Campaign goal *</span>
              <input
                type="text"
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                placeholder="e.g. Help ops leaders spot where workflow automation fails in handoffs"
                className={INPUT_CLASS}
              />
            </label>

            <label className="flex flex-col gap-1.5 text-sm font-medium text-foreground">
              <span>Audience</span>
              <input
                type="text"
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                placeholder="e.g. Ops managers, product leaders"
                className={INPUT_CLASS}
              />
            </label>

            <label className="flex flex-col gap-1.5 text-sm font-medium text-foreground">
              <span>Topic / theme</span>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. AI Ops"
                className={INPUT_CLASS}
              />
            </label>

            <label className="flex flex-col gap-1.5 text-sm font-medium text-foreground">
              <span>Angle</span>
              <input
                type="text"
                value={angle}
                onChange={(e) => setAngle(e.target.value)}
                placeholder="Optional core angle"
                className={INPUT_CLASS}
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5 text-sm font-medium text-foreground">
                <span>Format</span>
                <select
                  value={format}
                  onChange={(e) => setFormat(e.target.value === "carousel" ? "carousel" : "text")}
                  className={INPUT_CLASS}
                >
                  <option value="text">Text</option>
                  <option value="carousel">Carousel</option>
                </select>
              </label>

              <label className="flex flex-col gap-1.5 text-sm font-medium text-foreground">
                <span>Length</span>
                <select
                  value={length}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v === "short" || v === "medium" || v === "long") setLength(v);
                  }}
                  className={INPUT_CLASS}
                >
                  <option value="short">Short</option>
                  <option value="medium">Medium</option>
                  <option value="long">Long</option>
                </select>
              </label>
            </div>

            <label className="flex flex-col gap-1.5 text-sm font-medium text-foreground md:col-span-2">
              <span>Key points (one per line)</span>
              <textarea
                rows={3}
                value={keyPoints}
                onChange={(e) => setKeyPoints(e.target.value)}
                placeholder="- Most automation breaks at human handoffs&#10;- Measure exception rate before speed"
                className={INPUT_CLASS}
              />
            </label>

            <label className="flex flex-col gap-1.5 text-sm font-medium text-foreground">
              <span>CTA</span>
              <input
                type="text"
                value={cta}
                onChange={(e) => setCta(e.target.value)}
                placeholder="Optional closing question"
                className={INPUT_CLASS}
              />
            </label>

            <label className="flex flex-col gap-1.5 text-sm font-medium text-foreground">
              <span>Link</span>
              <input
                type="text"
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder="Optional reference URL"
                className={INPUT_CLASS}
              />
            </label>
          </div>

          <label className="mt-4 inline-flex min-h-[36px] cursor-pointer items-center gap-2 text-sm text-muted">
            <input
              type="checkbox"
              checked={reviewRequired}
              onChange={(e) => setReviewRequired(e.target.checked)}
              className="h-4 w-4 rounded border-border-strong bg-background accent-accent focus:ring-2 focus:ring-focus-ring"
            />
            <span>Require manual review before export (healthcare / HR topics)</span>
          </label>

          <div className="mt-5 flex flex-wrap gap-2.5 border-t border-border pt-4">
            <button
              type="button"
              disabled={busy !== "" || goal.trim() === ""}
              onClick={() => void runGenerate("all")}
              className="min-h-[40px] rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"
            >
              {busy === "all" ? "Generating week..." : "Generate pillar & 21 posts"}
            </button>
            <button
              type="button"
              disabled={busy !== "" || goal.trim() === ""}
              onClick={() => void runGenerate("pillar")}
              className={SECONDARY_BTN_CLASS}
            >
              {busy === "pillar" ? "Generating pillar..." : "Generate pillar only"}
            </button>
            <button
              type="button"
              disabled={busy !== "" || pillarText.trim() === ""}
              onClick={() => void runGenerate("posts")}
              className={SECONDARY_BTN_CLASS}
            >
              {busy === "posts" ? "Generating posts..." : "Generate 21 posts from pillar"}
            </button>
          </div>
        </section>
      )}

      {/* Tab 2: Editable pillar.md */}
      {activeTab === "pillar" && (
        <section
          id="panel-pillar"
          role="tabpanel"
          aria-labelledby="tab-pillar"
          className="rounded-xl border border-border bg-surface p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 id="pillar-heading" className="text-lg font-semibold text-foreground">
                Pillar draft (pillar.md)
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                {weekState?.pillar
                  ? `Saved at content/${weekState.pillar.path}`
                  : "No pillar.md saved for this week yet. Generate one in Brief or write it below."}
              </p>
            </div>
            {typeof weekState?.pillar?.data?.model === "string" && (
              <span className="rounded-full border border-border bg-background px-2.5 py-0.5 text-xs text-muted">
                {weekState.pillar.data.model}
              </span>
            )}
          </div>

          <form onSubmit={handleSavePillar} className="mt-4 flex flex-col gap-3">
            <label htmlFor="pillar-draft-text" className="sr-only">
              Pillar draft content
            </label>
            <textarea
              id="pillar-draft-text"
              rows={12}
              value={pillarText}
              onChange={(e) => setPillarText(e.target.value)}
              placeholder="Your long-form pillar draft appears here..."
              className={`w-full leading-relaxed ${INPUT_CLASS}`}
            />
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="submit"
                disabled={busy !== "" || pillarText.trim() === ""}
                className="min-h-[40px] rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"
              >
                {busy === "save-pillar" ? "Saving..." : "Save pillar.md"}
              </button>
              <button
                type="button"
                disabled={busy !== "" || pillarText.trim() === ""}
                onClick={() => void runGenerate("posts")}
                className={SECONDARY_BTN_CLASS}
              >
                {busy === "posts" ? "Generating posts..." : "Generate 21 posts from pillar"}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Tab 3: 7-day x 3-channel Grid */}
      {activeTab === "schedule" && (
        <section
          id="panel-schedule"
          role="tabpanel"
          aria-labelledby="tab-schedule"
          className="flex flex-col gap-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 id="grid-heading" className="text-lg font-semibold text-foreground">
                7-day schedule ({week})
              </h2>
              <p className="text-sm text-muted">
                LinkedIn, Instagram, and Facebook posts for each day of the week.
              </p>
            </div>
          </div>

          {totalPosts === 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-4 text-sm">
              <p className="text-muted">
                No posts generated for <span className="font-mono text-foreground">{week}</span> yet. Fill out the
                campaign brief to generate 21 posts.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab("brief")}
                className="min-h-[36px] rounded-lg bg-accent px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              >
                Go to Brief
              </button>
            </div>
          )}

          <div className="flex flex-col gap-5">
            {weekDates.map((dateStr, idx) => (
              <div
                key={dateStr}
                className="rounded-xl border border-border bg-surface/80 p-4"
              >
                <div className="mb-3 flex items-center justify-between border-b border-border pb-2.5">
                  <h3 className="text-sm font-semibold text-foreground">
                    Day {idx + 1} · {formatDayHeading(dateStr)}{" "}
                    <span className="font-normal text-muted">({dateStr})</span>
                  </h3>
                </div>
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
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
      )}

      {/* Tab 4: Performance Loop Banner & Insights */}
      {activeTab === "performance" && (
        <div
          id="panel-performance"
          role="tabpanel"
          aria-labelledby="tab-performance"
        >
          <PerfPanel postOptions={perfPostOptions} syncTrigger={perfSyncTrigger} />
        </div>
      )}
    </div>
  );
}
