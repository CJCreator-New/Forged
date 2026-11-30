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
  voiceReady: boolean | null;
  humanise: boolean | null;
  latestWeek: string | null;
};

export default function Nav() {
  const pathname = usePathname() ?? "/";
  const [status, setStatus] = useState<RailStatus>({
    voiceReady: null,
    humanise: null,
    latestWeek: null,
  });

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
          setStatus({ voiceReady, humanise, latestWeek });
        }
      } catch {
        // Non-critical rail indicators; fail silently.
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
    <aside className="border-b border-[#1E293B] bg-[#0F1623] md:sticky md:top-0 md:flex md:h-screen md:w-60 md:shrink-0 md:flex-col md:justify-between md:border-r md:border-b-0">
      <div className="p-4">
        <Link
          href="/"
          className="flex items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#818CF8]"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#6366F1] font-mono text-sm font-bold text-white">
            P
          </span>
          <div>
            <div className="text-sm font-semibold tracking-tight text-white">Postline</div>
            <div className="text-[11px] text-[#94A3B8]">Local Studio</div>
          </div>
        </Link>

        <nav aria-label="Main navigation" className="mt-4 md:mt-6">
          <ul className="flex gap-1 overflow-x-auto pb-1 md:flex-col md:pb-0">
            {NAV_ITEMS.map(({ href, label }) => {
              const active = href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#818CF8] ${
                      active
                        ? "bg-[#6366F1]/20 text-white ring-1 ring-[#6366F1]/50"
                        : "text-[#94A3B8] hover:bg-[#162032] hover:text-white"
                    }`}
                  >
                    <span>{label}</span>
                    {href === "/voice" && status.voiceReady !== null && (
                      <span
                        className={`ml-2 h-2 w-2 rounded-full ${
                          status.voiceReady ? "bg-[#10B981]" : "bg-[#F59E0B]"
                        }`}
                        title={status.voiceReady ? "voice.md loaded" : "voice.md not set"}
                      />
                    )}
                    {href === "/week" && status.latestWeek && (
                      <span className="ml-2 rounded bg-[#1E293B] px-1.5 py-0.5 font-mono text-[10px] text-[#CBD5E1]">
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

      {/* Rail Footer: Local Health */}
      <div className="hidden space-y-2 border-t border-[#1E293B] p-4 text-xs text-[#94A3B8] md:block">
        <div className="flex items-center justify-between">
          <span>Voice guide</span>
          <span className={status.voiceReady ? "font-medium text-[#34D399]" : "text-[#FBBF24]"}>
            {status.voiceReady === null ? "…" : status.voiceReady ? "Loaded" : "Not set"}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span>Humanise</span>
          <span className="text-[#E2E8F0]">
            {status.humanise === null ? "…" : status.humanise ? "On" : "Off"}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span>Storage</span>
          <span className="font-mono text-[11px] text-[#818CF8]">content/</span>
        </div>
      </div>
    </aside>
  );
}
