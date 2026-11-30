"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const NAV_ITEMS = [
  { href: "/", label: "Studio" },
  { href: "/daily", label: "Daily" },
  { href: "/week", label: "Week" },
  { href: "/carousel", label: "Carousel" },
  { href: "/voice", label: "Voice" },
  { href: "/settings", label: "Settings" },
] as const;

type RailStatus = {
  loaded: boolean;
  voiceReady: boolean | null;
  humanise: boolean | null;
  latestWeek: string | null;
};

type ThemeMode = "dark" | "light";

function getInitialTheme(): ThemeMode {
  if (typeof window === "undefined") return "dark";
  const stored = window.localStorage.getItem("postline-theme");
  if (stored === "light" || stored === "dark") return stored;
  return window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

export default function Nav() {
  const pathname = usePathname() ?? "/";
  const [status, setStatus] = useState<RailStatus>({
    loaded: false,
    voiceReady: null,
    humanise: null,
    latestWeek: null,
  });
  const [themeMode, setThemeMode] = useState<ThemeMode>("dark");

  useEffect(() => {
    const resolved = getInitialTheme();
    document.documentElement.setAttribute("data-theme", resolved);
    const id = requestAnimationFrame(() => setThemeMode(resolved));
    return () => cancelAnimationFrame(id);
  }, []);

  function toggleTheme() {
    const next: ThemeMode = themeMode === "dark" ? "light" : "dark";
    setThemeMode(next);
    document.documentElement.setAttribute("data-theme", next);
    try {
      window.localStorage.setItem("postline-theme", next);
    } catch {
      // Ignore storage errors in restricted contexts.
    }
  }

  useEffect(() => {
    if (pathname.startsWith("/prototype")) return;
    let cancelled = false;

    void (async () => {
      try {
        const [voiceRes, featuresRes, weekRes] = await Promise.all([
          fetch("/api/voice").catch(() => null),
          fetch("/api/features").catch(() => null),
          fetch("/api/week").catch(() => null),
        ]);
        if (cancelled) return;

        let voiceReady: boolean | null = null;
        if (voiceRes?.ok) {
          const v = (await voiceRes.json().catch(() => ({}))) as { exists?: boolean };
          voiceReady = v.exists === true;
        }

        let humanise: boolean | null = null;
        if (featuresRes?.ok) {
          const rows = (await featuresRes.json().catch(() => [])) as Array<{ key?: string; currentValue?: unknown }>;
          if (Array.isArray(rows)) {
            const row = rows.find((r) => r.key === "humanise");
            if (row) humanise = row.currentValue === true;
          }
        }

        let latestWeek: string | null = null;
        if (weekRes?.ok) {
          const w = (await weekRes.json().catch(() => ({}))) as { weeks?: unknown };
          if (Array.isArray(w.weeks) && typeof w.weeks[0] === "string") {
            latestWeek = w.weeks[0];
          }
        }

        if (!cancelled) {
          setStatus({ loaded: true, voiceReady, humanise, latestWeek });
        }
      } catch {
        if (!cancelled) {
          setStatus((prev) => ({ ...prev, loaded: true }));
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pathname]);

  if (pathname.startsWith("/prototype")) {
    return null;
  }

  return (
    <aside className="max-w-full overflow-x-hidden border-b border-border bg-surface-rail md:sticky md:top-0 md:flex md:h-screen md:w-60 md:shrink-0 md:flex-col md:justify-between md:border-r md:border-b-0">
      <div className="p-4">
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/"
            className="flex min-h-[40px] items-center gap-2.5 rounded-lg pr-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent font-mono text-sm font-bold text-white">
              P
            </span>
            <div>
              <div className="text-sm font-semibold tracking-tight text-foreground">Postline</div>
              <div className="text-xs text-muted">Local Studio</div>
            </div>
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${themeMode === "dark" ? "light" : "dark"} theme`}
            aria-pressed={themeMode === "light"}
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-surface-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring md:hidden"
          >
            {themeMode === "dark" ? "Light" : "Dark"}
          </button>
        </div>

        <nav aria-label="Main navigation" className="mt-3 md:mt-6">
          <ul className="flex gap-1.5 overflow-x-auto pb-1 md:flex-col md:gap-1 md:pb-0">
            {NAV_ITEMS.map(({ href, label }) => {
              const active = href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-[40px] items-center justify-between rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring ${
                      active
                        ? "bg-accent-soft text-foreground ring-1 ring-accent/50"
                        : "text-muted hover:bg-surface-elevated hover:text-foreground"
                    }`}
                  >
                    <span>{label}</span>
                    {href === "/voice" && status.voiceReady !== null && (
                      <span className="ml-2 inline-flex items-center">
                        <span
                          aria-hidden="true"
                          className={`h-2 w-2 rounded-full ${
                            status.voiceReady ? "bg-success-text" : "bg-warning-text"
                          }`}
                          title={status.voiceReady ? "voice.md loaded" : "voice.md not set"}
                        />
                        <span className="sr-only">
                          {status.voiceReady ? "(voice.md loaded)" : "(voice.md not set)"}
                        </span>
                      </span>
                    )}
                    {href === "/week" && status.latestWeek && (
                      <span className="ml-2 rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-xs text-foreground">
                        {status.latestWeek}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>

      {/* Rail Footer: Theme Switch & Local Health */}
      <div className="hidden space-y-2.5 border-t border-border p-4 text-xs text-muted md:block">
        <div className="flex items-center justify-between gap-2 pb-1">
          <span>Theme</span>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${themeMode === "dark" ? "light" : "dark"} theme`}
            aria-pressed={themeMode === "light"}
            className="inline-flex min-h-[32px] items-center rounded-md border border-border-strong bg-surface px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-surface-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          >
            {themeMode === "dark" ? "Dark · Switch" : "Light · Switch"}
          </button>
        </div>
        <div className="flex items-center justify-between">
          <span>Voice guide</span>
          <span
            className={
              status.voiceReady === true
                ? "font-medium text-success-text"
                : status.voiceReady === false
                  ? "font-medium text-warning-text"
                  : "text-muted"
            }
          >
            {!status.loaded ? "Checking…" : status.voiceReady === null ? "Unavailable" : status.voiceReady ? "Loaded" : "Not set"}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span>Humanise</span>
          <span className="text-foreground">
            {!status.loaded ? "Checking…" : status.humanise === null ? "—" : status.humanise ? "On" : "Off"}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span>Storage</span>
          <span className="font-mono text-xs text-accent-text">content/</span>
        </div>
      </div>
    </aside>
  );
}
