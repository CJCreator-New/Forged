"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button, Card, Field, TextInput } from "@/components/ui";
import { featureValue, useStudioStatus } from "@/lib/client/use-studio-status";

const WORKFLOW_LINKS = [
  { href: "/daily", title: "Daily", subtitle: "Topic → Angles → 3-channel drafts", description: "Turn one topic into angles, pick one, and draft LinkedIn, Instagram, and Facebook posts." },
  { href: "/week", title: "Week", subtitle: "Brief → Pillar → 21 posts + reach", description: "Build a pillar draft, generate a 7-day × 3-channel schedule, log reach, and export ZIP." },
  { href: "/carousel", title: "Carousel", subtitle: "Slides, live canvas & PNG/PDF render", description: "Generate slide outlines, customize themes with a live preview, and render decks locally." },
  { href: "/voice", title: "Voice", subtitle: "Writing style profile (voice.md)", description: "Paste 3 to 5 writing samples or inspect your voice guide used across all drafts." },
  { href: "/settings", title: "Settings", subtitle: "Feature switches, keys & models", description: "Toggle optional features, verify local API key status, and inspect model routing." },
] as const;

function Stat({ label, value, note, noteInk = "text-muted", capitalize }: { label: string; value: ReactNode; note: string; noteInk?: string; capitalize?: boolean }) {
  return (
    <Card pad="p-4">
      <div className="text-xs text-muted">{label}</div>
      <div className={`mt-1 text-xl font-semibold ${capitalize ? "capitalize " : ""}text-foreground`}>{value}</div>
      <div className={`mt-1 text-xs ${noteInk}`}>{note}</div>
    </Card>
  );
}

export default function Home() {
  const router = useRouter();
  const [quickTopic, setQuickTopic] = useState("");
  const { loaded, voiceReady, weeks, features } = useStudioStatus("page");
  const theme = featureValue(features, "theme");
  const activeTheme = typeof theme === "string" ? theme : "clean-light";

  function handleQuickStart(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = quickTopic.trim();
    router.push(trimmed ? `/daily?topic=${encodeURIComponent(trimmed)}` : "/daily");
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
      <form onSubmit={handleQuickStart} className="mt-6 rounded-xl border border-border bg-surface p-4 sm:p-5">
        <Field id="home-quick-topic" look="block-sm" label="Quick-start a daily topic" />
        <div className="mt-2.5 flex flex-col gap-2.5 sm:flex-row">
          <TextInput
            id="home-quick-topic"
            type="text"
            value={quickTopic}
            onChange={(e) => setQuickTopic(e.target.value)}
            placeholder="e.g. Why local-first tools beat SaaS bloat"
            look="hero"
          />
          <Button type="submit" variant="primary-hero">
            Draft angles →
          </Button>
        </div>
      </form>

      {/* Live Readiness Cards */}
      <section aria-label="Studio readiness" className="mt-6 grid gap-4 sm:grid-cols-3">
        <Stat
          label="Voice Profile"
          value={!loaded ? "Checking…" : voiceReady === null ? "Unavailable" : voiceReady ? "voice.md" : "Not set"}
          noteInk={voiceReady === true ? "text-success-text" : voiceReady === false ? "text-warning-text" : "text-muted"}
          note={
            !loaded
              ? "Loading status"
              : voiceReady === null
                ? "Could not reach /api/voice"
                : voiceReady
                  ? "Active across drafts"
                  : "Add 3–5 samples in Voice"
          }
        />
        <Stat label="Saved Weeks" value={!loaded ? "…" : weeks === null ? "—" : weeks.length} note="7-day × 3-channel plans" />
        <Stat label="Carousel Theme" capitalize value={activeTheme.replace("-", " ")} noteInk="text-accent-text" note="Live 4:5 preview ready" />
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
