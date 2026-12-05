"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Button, cls } from "@/components/ui";
import { useStudioStatus } from "@/lib/client/use-studio-status";

const NAV_ITEMS = [
  { href: "/", label: "Studio" },
  { href: "/daily", label: "Daily" },
  { href: "/week", label: "Week" },
  { href: "/carousel", label: "Carousel" },
  { href: "/voice", label: "Voice" },
  { href: "/settings", label: "Settings" },
] as const;

type ThemeMode = "dark" | "light";

function getInitialTheme(): ThemeMode {
  if (typeof window === "undefined") return "dark";
  const stored = window.localStorage.getItem("postline-theme");
  if (stored === "light" || stored === "dark") return stored;
  return window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function RailRow({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div className={`flex items-center justify-between${className ? ` ${className}` : ""}`}>
      <span>{label}</span>
      {children}
    </div>
  );
}

export default function Nav() {
  const pathname = usePathname() ?? "/";
  const hidden = pathname.startsWith("/prototype");
  const { loaded, voiceReady, weeks, features } = useStudioStatus("nav", { enabled: !hidden, reloadKey: pathname });
  const humaniseRow = features?.find((r) => r.key === "humanise");
  const humanise = humaniseRow ? humaniseRow.currentValue === true : null;
  const latestWeek = typeof weeks?.[0] === "string" ? weeks[0] : null;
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

  if (hidden) return null;
  const themeProps = {
    type: "button" as const,
    onClick: toggleTheme,
    "aria-label": `Switch to ${themeMode === "dark" ? "light" : "dark"} theme`,
    "aria-pressed": themeMode === "light",
  };

  return (
    <aside className="max-w-full overflow-x-hidden border-b border-border bg-surface-rail md:sticky md:top-0 md:flex md:h-screen md:w-60 md:shrink-0 md:flex-col md:justify-between md:border-r md:border-b-0">
      <div className="p-4">
        <div className="flex items-center justify-between gap-2">
          <Link href="/" className={`flex min-h-[40px] items-center gap-2.5 rounded-lg pr-2 ${cls.outline}`}>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent font-mono text-sm font-bold text-white">P</span>
            <div>
              <div className="text-sm font-semibold tracking-tight text-foreground">Postline</div>
              <div className="text-xs text-muted">Local Studio</div>
            </div>
          </Link>
          <Button {...themeProps} variant="icon-36">
            {themeMode === "dark" ? "Light" : "Dark"}
          </Button>
        </div>

        <nav aria-label="Main navigation" className="mt-3 md:mt-6">
          <ul className="flex flex-wrap gap-1.5 md:flex-col md:gap-1">
            {NAV_ITEMS.map(({ href, label }) => {
              const active = href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-[40px] items-center justify-between rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors ${cls.outline} ${
                      active ? "bg-accent-soft text-foreground ring-1 ring-accent/50" : "text-muted hover:bg-surface-elevated hover:text-foreground"
                    }`}
                  >
                    <span>{label}</span>
                    {href === "/voice" && voiceReady !== null && (
                      <span className="ml-2 inline-flex items-center">
                        <span
                          aria-hidden="true"
                          className={`h-2 w-2 rounded-full ${voiceReady ? "bg-success-text" : "bg-warning-text"}`}
                          title={voiceReady ? "voice.md loaded" : "voice.md not set"}
                        />
                        <span className="sr-only">{voiceReady ? "(voice.md loaded)" : "(voice.md not set)"}</span>
                      </span>
                    )}
                    {href === "/week" && latestWeek && (
                      <span className="ml-2 rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-xs text-foreground">{latestWeek}</span>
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
        <RailRow label="Theme" className="gap-2 pb-1">
          <Button {...themeProps} variant="surface-32-xs-outline">
            {themeMode === "dark" ? "Dark · Switch" : "Light · Switch"}
          </Button>
        </RailRow>
        <RailRow label="Voice guide">
          <span className={voiceReady === null ? "text-muted" : `font-medium ${voiceReady ? "text-success-text" : "text-warning-text"}`}>
            {!loaded ? "Checking…" : voiceReady === null ? "Unavailable" : voiceReady ? "Loaded" : "Not set"}
          </span>
        </RailRow>
        <RailRow label="Humanise">
          <span className="text-foreground">{!loaded ? "Checking…" : humanise === null ? "—" : humanise ? "On" : "Off"}</span>
        </RailRow>
        <RailRow label="Storage">
          <span className="font-mono text-xs text-accent-text">content/</span>
        </RailRow>
      </div>
    </aside>
  );
}
