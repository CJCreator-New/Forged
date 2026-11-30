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
    <main className="mx-auto w-full max-w-5xl px-5 py-8 md:px-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1E293B] pb-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">Studio Overview</h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Your personal AI content studio. Everything stays locally in{" "}
            <code className="font-mono text-xs text-[#818CF8]">content/</code>.
          </p>
        </div>
        <Link
          href="/daily"
          className="rounded-lg bg-[#6366F1] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#4F46E5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#818CF8]"
        >
          + New daily post
        </Link>
      </header>

      {/* Quick-start Topic Launcher */}
      <form
        onSubmit={handleQuickStart}
        className="mt-6 rounded-xl border border-[#1E293B] bg-[#131A26] p-4 sm:p-5"
      >
        <label htmlFor="home-quick-topic" className="block text-sm font-medium text-white">
          Quick-start a daily topic
        </label>
        <div className="mt-2.5 flex flex-col gap-2.5 sm:flex-row">
          <input
            id="home-quick-topic"
            type="text"
            value={quickTopic}
            onChange={(e) => setQuickTopic(e.target.value)}
            placeholder="e.g. Why local-first tools beat SaaS bloat"
            className="flex-1 rounded-lg border border-[#334155] bg-[#0B0F17] px-3.5 py-2 text-sm text-white placeholder:text-[#64748B] focus-visible:outline-2 focus-visible:outline-[#818CF8]"
          />
          <button
            type="submit"
            className="rounded-lg bg-[#6366F1] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#4F46E5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#818CF8]"
          >
            Draft angles →
          </button>
        </div>
      </form>

      {/* Live Readiness Cards */}
      <section aria-label="Studio readiness" className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#1E293B] bg-[#131A26] p-4">
          <div className="text-xs text-[#94A3B8]">Voice Profile</div>
          <div className="mt-1 text-xl font-semibold text-white">
            {voiceExists === null ? "Checking…" : voiceExists ? "voice.md" : "Not set"}
          </div>
          <div className={`mt-1 text-xs ${voiceExists ? "text-[#34D399]" : "text-[#FBBF24]"}`}>
            {voiceExists === null ? "Loading status" : voiceExists ? "Active across drafts" : "Add 3–5 samples in Voice"}
          </div>
        </div>
        <div className="rounded-xl border border-[#1E293B] bg-[#131A26] p-4">
          <div className="text-xs text-[#94A3B8]">Saved Weeks</div>
          <div className="mt-1 text-xl font-semibold text-white">
            {savedWeeksCount === null ? "…" : savedWeeksCount}
          </div>
          <div className="mt-1 text-xs text-[#94A3B8]">7-day × 3-channel plans</div>
        </div>
        <div className="rounded-xl border border-[#1E293B] bg-[#131A26] p-4">
          <div className="text-xs text-[#94A3B8]">Carousel Theme</div>
          <div className="mt-1 text-xl font-semibold capitalize text-white">{activeTheme.replace("-", " ")}</div>
          <div className="mt-1 text-xs text-[#818CF8]">Live 4:5 preview ready</div>
        </div>
      </section>

      {/* Workflow Directory */}
      <nav aria-label="Workflow navigation" className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {WORKFLOW_LINKS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="group flex flex-col justify-between rounded-xl border border-[#1E293B] bg-[#131A26] p-5 transition-colors hover:border-[#6366F1]/60 hover:bg-[#162032] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#818CF8]"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-white">{item.title}</h2>
                <span className="text-xs font-medium text-[#818CF8] transition-transform group-hover:translate-x-0.5">
                  Open →
                </span>
              </div>
              <p className="mt-1 text-xs font-medium text-[#CBD5E1]">{item.subtitle}</p>
              <p className="mt-2 text-sm text-[#94A3B8]">{item.description}</p>
            </div>
          </Link>
        ))}
      </nav>
    </main>
  );
}
