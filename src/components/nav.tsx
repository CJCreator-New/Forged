"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { Icon, IconButton, Kbd, Segmented, cx, type IconName } from "@/components/ui";
import { useStudioStatus } from "@/lib/client/use-studio-status";
import { CommandPalette, type Command } from "./command-palette";

const NAV_ITEMS = [
  { href: "/", label: "Studio", icon: "layout-dashboard" },
  { href: "/daily", label: "Daily", icon: "pen-line" },
  { href: "/week", label: "Week", icon: "calendar-days" },
  { href: "/carousel", label: "Carousel", icon: "gallery-horizontal-end" },
  { href: "/voice", label: "Voice", icon: "feather" },
  { href: "/settings", label: "Settings", icon: "settings" },
] as const satisfies readonly { href: string; label: string; icon: IconName }[];

type ThemeMode = "dark" | "light";

const THEME_KEY = "postline-theme";
const THEME_OPTIONS = [
  { value: "light", label: "Light", icon: "sun" },
  { value: "dark", label: "Dark", icon: "moon" },
] as const;

export function systemTheme(
  win: { localStorage?: Pick<Storage, "getItem">; matchMedia?: (query: string) => { matches: boolean } } = window,
): ThemeMode {
  let stored: string | null = null;
  try {
    stored = win.localStorage?.getItem(THEME_KEY) ?? null;
  } catch {
    stored = null;
  }
  if (stored === "light" || stored === "dark") return stored;
  return win.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function readTheme(): ThemeMode | null {
  const t = document.documentElement.getAttribute("data-theme");
  return t === "light" || t === "dark" ? t : null;
}

function subscribeTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

function applyTheme(next: ThemeMode) {
  document.documentElement.setAttribute("data-theme", next);
  try {
    window.localStorage.setItem(THEME_KEY, next);
  } catch {
  }
}

function StatusRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-6 items-center justify-between gap-3">
      <dt className="text-subtle">{label}</dt>
      <dd className="flex items-center gap-1.5 font-medium text-foreground">{children}</dd>
    </div>
  );
}

const BAR = "max-lg:fixed max-lg:inset-x-0 max-lg:z-(--z-rail) max-lg:bg-surface-rail/90 max-lg:backdrop-blur-md short:max-lg:static";

export default function Nav() {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const { loaded, voiceReady, weeks, features } = useStudioStatus("nav", { reloadKey: pathname });
  const humaniseRow = features?.find((r) => r.key === "humanise");
  const humanise = humaniseRow ? humaniseRow.currentValue === true : null;
  const latestWeek = typeof weeks?.[0] === "string" ? weeks[0] : null;
  const theme = useSyncExternalStore(subscribeTheme, readTheme, () => null);
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    if (readTheme() === null) document.documentElement.setAttribute("data-theme", systemTheme());
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key.toLowerCase() !== "k" || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
      e.preventDefault();
      setPaletteOpen((v) => !v);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const other: ThemeMode = theme === "light" ? "dark" : "light";
  const commands = useMemo<Command[]>(
    () => [
      ...NAV_ITEMS.map((item) => ({ id: `go-${item.label}`, label: item.label, group: "Go to", icon: item.icon, run: () => router.push(item.href) })),
      { id: "new-daily", label: "New daily post", group: "Create", icon: "plus" as const, keywords: "draft write topic angles", run: () => router.push("/daily") },
      { id: "theme", label: `Switch to ${other} theme`, group: "Appearance", icon: other === "light" ? ("sun" as const) : ("moon" as const), keywords: "dark light mode", run: () => applyTheme(other) },
    ],
    [router, other],
  );
  const draftCommand = useCallback(
    (query: string): Command => ({
      id: "draft-topic",
      label: `Draft a daily post about “${query}”`,
      group: "Create",
      icon: "pen-line",
      run: () => router.push(`/daily?topic=${encodeURIComponent(query)}`),
    }),
    [router],
  );
  const closePalette = useCallback(() => setPaletteOpen(false), []);

  return (
    <aside className="border-border bg-surface-rail lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-(--rail) lg:shrink-0 lg:flex-col lg:overflow-y-auto lg:border-r">
      <div className={cx(BAR, "@container flex h-(--topbar) items-center gap-1 border-border px-3 max-lg:top-0 max-lg:border-b lg:h-auto lg:px-4 lg:pt-5")}>
        <Link href="/" className="mr-auto flex min-h-11 items-center gap-2.5 rounded-lg pr-2">
          <span aria-hidden="true" className="grid size-8 place-items-center rounded-lg bg-accent font-serif text-lg font-semibold text-on-accent shadow-1 inset-shadow-highlight">
            P
          </span>
          <span className="grid leading-tight max-lg:@max-3xs:sr-only">
            <span className="text-sm font-semibold text-foreground">Postline</span>
            <span className="text-xs text-subtle">Local studio</span>
          </span>
        </Link>
        <IconButton label="Jump to a screen or action" icon="search" tipSide="bottom" tipAlign="end" className="lg:hidden" onClick={() => setPaletteOpen(true)} />
        <IconButton
          label={`Switch to ${other} theme`}
          icon={other === "light" ? "sun" : "moon"}
          tipSide="bottom" tipAlign="end"
          className="lg:hidden"
          onClick={() => applyTheme(other)}
        />
      </div>

      <div className="hidden px-4 pt-4 lg:block">
        <button
          type="button"
          aria-keyshortcuts="Control+K Meta+K"
          onClick={() => setPaletteOpen(true)}
          className="flex min-h-(--control) w-full items-center gap-2.5 rounded-lg border border-border bg-surface px-3 text-sm text-subtle shadow-1 transition-colors hover:border-border-strong hover:text-foreground"
        >
          <Icon name="search" size={16} />
          <span className="flex-1 text-left">Jump to…</span>
          <Kbd>Ctrl K</Kbd>
        </button>
      </div>

      <nav aria-label="Main navigation" className={cx(BAR, "@container safe-bottom border-border max-lg:bottom-0 max-lg:border-t short:max-lg:border-t-0 short:max-lg:border-b lg:px-3 lg:pt-4")}>
        <ul className="grid grid-cols-6 lg:grid-cols-1 lg:gap-0.5">
          {NAV_ITEMS.map(({ href, label, icon }) => {
            const active = href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
            return (
              <li key={href} className="min-w-0">
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cx(
                    "group relative flex h-(--tabbar) flex-col items-center justify-center gap-1 text-overline font-medium tracking-normal -outline-offset-2 transition-colors lg:h-auto lg:min-h-(--control) lg:flex-row lg:justify-start lg:gap-3 lg:rounded-lg lg:px-3 lg:text-sm lg:outline-offset-2",
                    active ? "font-semibold text-accent-text lg:bg-accent-soft lg:text-foreground" : "text-muted hover:text-foreground lg:hover:bg-sunken",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cx(
                      "absolute top-0 h-0.5 w-8 max-w-full rounded-full bg-accent transition-opacity lg:top-1/2 lg:-left-3 lg:h-5 lg:w-1 lg:-translate-y-1/2",
                      active ? "opacity-100" : "opacity-0",
                    )}
                  />
                  <span className="relative">
                    <Icon name={icon} size={20} className={active ? "text-accent-text" : undefined} />
                    {href === "/voice" && voiceReady !== null && (
                      <span
                        aria-hidden="true"
                        className={cx("absolute -top-0.5 -right-1 size-2 rounded-full ring-2 ring-surface-rail lg:hidden", voiceReady ? "bg-success-text" : "bg-warning-text")}
                      />
                    )}
                  </span>
                  <span className="truncate max-lg:@max-3xs:sr-only">{label}</span>
                  {href === "/voice" && voiceReady !== null && (
                    <>
                      <span
                        aria-hidden="true"
                        title={voiceReady ? "voice.md loaded" : "voice.md not set"}
                        className={cx("ml-auto size-2 rounded-full max-lg:hidden", voiceReady ? "bg-success-text" : "bg-warning-text")}
                      />
                      <span className="sr-only">{voiceReady ? "(voice.md loaded)" : "(voice.md not set)"}</span>
                    </>
                  )}
                  {href === "/week" && latestWeek && (
                    <span className="ml-auto rounded-sm border border-border bg-surface px-1.5 py-px font-mono text-xs font-normal text-muted tabular-nums max-lg:hidden">{latestWeek}</span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="mt-auto hidden border-t border-border p-4 lg:block">
        <p id="rail-status" className="text-overline uppercase text-subtle">
          Studio status
        </p>
        <dl aria-labelledby="rail-status" className="mt-2 grid gap-1 text-meta">
          <StatusRow label="Voice guide">
            {loaded && voiceReady !== null && <Icon name={voiceReady ? "circle-check" : "triangle-alert"} size={14} className={voiceReady ? "text-success-text" : "text-warning-text"} />}
            {!loaded ? "Checking…" : voiceReady === null ? "Unavailable" : voiceReady ? "Loaded" : "Not set"}
          </StatusRow>
          <StatusRow label="Humanise">{!loaded ? "Checking…" : humanise === null ? "—" : humanise ? "On" : "Off"}</StatusRow>
          <StatusRow label="Storage">
            <span className="font-mono text-xs font-normal text-accent-text">content/</span>
          </StatusRow>
        </dl>
        <Segmented name="app-theme" label="Theme" fill className="mt-4" value={theme} options={THEME_OPTIONS} onChange={applyTheme} />
      </div>

      <CommandPalette open={paletteOpen} onClose={closePalette} commands={commands} fallback={draftCommand} />
    </aside>
  );
}
