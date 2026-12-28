"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui";
import { SECTIONS, TRACKED_IDS, activeSection, sectionFromHash } from "./sections";

const READING_LINE = 120;

const LINK =
  "inline-flex min-h-(--control-sm) items-center whitespace-nowrap rounded-full border border-border bg-surface px-3 text-meta font-medium text-muted hover:border-border-strong hover:text-foreground @4xl:-ml-px @4xl:flex @4xl:rounded-none @4xl:border-0 @4xl:border-l-2 @4xl:border-transparent @4xl:bg-transparent @4xl:px-4 @4xl:text-sm @4xl:font-normal @4xl:aria-[current]:border-accent @4xl:aria-[current]:font-medium @4xl:aria-[current]:text-foreground";

function useActiveSection(): [string, (id: string) => void] {
  const [active, setActive] = useState(TRACKED_IDS[0]);
  const pinned = useRef(false);

  const pin = useCallback((id: string) => {
    pinned.current = true;
    setActive(id);
  }, []);

  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      if (pinned.current) return;
      const tops = TRACKED_IDS.flatMap((id) => {
        const el = document.getElementById(id);
        return el ? [{ id, top: el.getBoundingClientRect().top }] : [];
      });
      const atEnd = window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      const next = activeSection(tops, READING_LINE, atEnd);
      if (next) setActive(next);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    const followHash = () => {
      const id = sectionFromHash(window.location.hash);
      if (id) pin(id);
      else schedule();
    };
    const release = () => {
      pinned.current = false;
      schedule();
    };
    frame = requestAnimationFrame(() => {
      frame = 0;
      followHash();
    });
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("hashchange", followHash);
    window.addEventListener("wheel", release, { passive: true });
    window.addEventListener("touchmove", release, { passive: true });
    window.addEventListener("keydown", release);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("hashchange", followHash);
      window.removeEventListener("wheel", release);
      window.removeEventListener("touchmove", release);
      window.removeEventListener("keydown", release);
    };
  }, [pin]);

  return [active, pin];
}

export function SectionNav() {
  const [active, pin] = useActiveSection();
  return (
    <nav aria-label="Settings sections" className="min-w-0 @4xl:order-2">
      <div className="@4xl:sticky @4xl:top-8">
        <p className="hidden text-overline uppercase text-subtle @4xl:mb-3 @4xl:block">On this page</p>
        <ul className="relative -mx-1 flex gap-2 overflow-x-auto p-1 @4xl:mx-0 @4xl:flex-col @4xl:gap-0 @4xl:overflow-visible @4xl:border-l @4xl:border-border @4xl:p-0">
          {SECTIONS.map((section) => (
            <li key={section.id} className={cx("shrink-0", section.parent && "@max-4xl:hidden")}>
              <a
                href={`#${section.id}`}
                aria-current={active === section.id ? "location" : undefined}
                onClick={() => pin(section.id)}
                onFocus={(e) => e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" })}
                className={cx(LINK, section.child && "@4xl:pl-7")}
              >
                {section.label}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
