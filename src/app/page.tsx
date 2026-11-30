"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const WORKFLOW_LINKS = [
  {
    href: "/daily",
    title: "Daily",
    subtitle: "Topic → Angles → 3-channel drafts",
    description: "Turn one topic into angles, pick one, and draft LinkedIn, Instagram, and Facebook posts.",
  },
  {
    href: "/week",
    title: "Week",
    subtitle: "Brief → Pillar → 21 posts + reach",
    description: "Build a pillar draft, generate a 7-day × 3-channel schedule, log reach, and export ZIP.",
  },
  {
    href: "/carousel",
    title: "Carousel",
    subtitle: "Slides, live canvas & PNG/PDF render",
    description: "Generate slide outlines, customize themes with a live preview, and render decks locally.",
  },
  {
    href: "/voice",
    title: "Voice",
    subtitle: "Writing style profile (voice.md)",
    description: "Paste 3 to 5 writing samples or inspect your voice guide used across all drafts.",
  },
  {
    href: "/settings",
    title: "Settings",
    subtitle: "Feature switches, keys & models",
    description: "Toggle optional features, verify local API key status, and inspect model routing.",
  },
] as const;

export default function Home() {
  const router = useRouter();
  const [quickTopic, setQuickTopic] = useState("");
  const [statusLoaded, setStatusLoaded] = useState(false);
  const [voiceExists, setVoiceExists] = useState<boolean | null>(null);
  const [savedWeeksCount, setSavedWeeksCount] = useState<number | null>(null);
  const [activeTheme, setActiveTheme] = useState<string>("clean-light");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [voiceRes, weekRes, featRes] = await Promise.all([
          fetch("/api/voice").catch(() => null),
          fetch("/api/week").catch(() => null),
          fetch("/api/features").catch(() => null),
        ]);
        if (cancelled) return;
        if (voiceRes?.ok) {
          const v = (await voiceRes.json().catch(() => ({}))) as { exists?: boolean };
          setVoiceExists(v.exists === true);
        }
        if (weekRes?.ok) {
          const w = (await weekRes.json().catch(() => ({}))) as { weeks?: unknown };
          if (Array.isArray(w.weeks)) setSavedWeeksCount(w.weeks.length);
        }
        if (featRes?.ok) {
          const rows = (await featRes.json().catch(() => [])) as Array<{ key?: string; currentValue?: unknown }>;
          if (Array.isArray(rows)) {
            const themeRow = rows.find((r) => r.key === "theme");
            if (typeof themeRow?.currentValue === "string") setActiveTheme(themeRow.currentValue);
          }
        }
      } catch {
        // Non-critical overview metrics.
      } finally {
        if (!cancelled) setStatusLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  function handleQuickStart(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = quickTopic.trim();
    if (!trimmed) {
      router.push("/daily");
      return;
    }
    router.push(`/daily?topic=${encodeURIComponent(trimmed)}`);
  }

  return (
    <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-5xl px-5 py-8 focus:outline-none md:px-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">Studio Overview</h1>
          <p className="mt-1 text-sm text-muted">
            Your personal AI content studio. Everything stays locally in{" "}
            <code className="font-mono text-xs text-accent-text">content/</code>.
          </p>
        </div>
        <Link
          href="/daily"
          className="inline-flex min-h-[40px] items-center rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
        >
          + New daily post
        </Link>
      </header>

      {/* Quick-start Topic Launcher */}
      <form
        onSubmit={handleQuickStart}
        className="mt-6 rounded-xl border border-border bg-surface p-4 sm:p-5"
      >
        <label htmlFor="home-quick-topic" className="block text-sm font-medium text-foreground">
          Quick-start a daily topic
        </label>
        <div className="mt-2.5 flex flex-col gap-2.5 sm:flex-row">
          <input
            id="home-quick-topic"
            type="text"
            value={quickTopic}
            onChange={(e) => setQuickTopic(e.target.value)}
            placeholder="e.g. Why local-first tools beat SaaS bloat"
            className="min-h-[42px] flex-1 rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm text-foreground placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          />
          <button
            type="submit"
            className="min-h-[42px] rounded-lg bg-accent px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          >
            Draft angles →
          </button>
        </div>
      </form>

      {/* Live Readiness Cards */}
      <section aria-label="Studio readiness" className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-surface p-4">
          <div className="text-xs text-muted">Voice Profile</div>
          <div className="mt-1 text-xl font-semibold text-foreground">
            {!statusLoaded ? "Checking…" : voiceExists === null ? "Unavailable" : voiceExists ? "voice.md" : "Not set"}
          </div>
          <div
            className={`mt-1 text-xs ${
              voiceExists === true ? "text-success-text" : voiceExists === false ? "text-warning-text" : "text-muted"
            }`}
          >
            {!statusLoaded
              ? "Loading status"
              : voiceExists === null
                ? "Could not reach /api/voice"
                : voiceExists
                  ? "Active across drafts"
                  : "Add 3–5 samples in Voice"}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-surface p-4">
          <div className="text-xs text-muted">Saved Weeks</div>
          <div className="mt-1 text-xl font-semibold text-foreground">
            {!statusLoaded ? "…" : savedWeeksCount === null ? "—" : savedWeeksCount}
          </div>
          <div className="mt-1 text-xs text-muted">7-day × 3-channel plans</div>
        </div>
        <div className="rounded-xl border border-border bg-surface p-4">
          <div className="text-xs text-muted">Carousel Theme</div>
          <div className="mt-1 text-xl font-semibold capitalize text-foreground">{activeTheme.replace("-", " ")}</div>
          <div className="mt-1 text-xs text-accent-text">Live 4:5 preview ready</div>
        </div>
      </section>

      {/* Workflow Directory */}
      <nav aria-label="Workflow navigation" className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {WORKFLOW_LINKS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="group flex flex-col justify-between rounded-xl border border-border bg-surface p-5 transition-colors hover:border-accent/60 hover:bg-surface-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-foreground">{item.title}</h2>
                <span className="text-xs font-medium text-accent-text transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none">
                  Open →
                </span>
              </div>
              <p className="mt-1 text-xs font-medium text-foreground">{item.subtitle}</p>
              <p className="mt-2 text-sm text-muted">{item.description}</p>
            </div>
          </Link>
        ))}
      </nav>
    </main>
  );
}
