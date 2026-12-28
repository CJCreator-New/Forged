"use client";

import { useEffect, useState } from "react";
import { cx } from "@/components/ui";
import { SECTIONS, TRACKED_IDS, activeSection } from "./sections";

const READING_LINE = 120;

const LINK =
  "inline-flex min-h-(--control-sm) items-center whitespace-nowrap rounded-full border border-border bg-surface px-3 text-meta font-medium text-muted transition-colors hover:border-border-strong hover:text-foreground @4xl:-ml-px @4xl:flex @4xl:rounded-none @4xl:border-0 @4xl:border-l-2 @4xl:border-transparent @4xl:bg-transparent @4xl:px-4 @4xl:text-sm @4xl:font-normal @4xl:aria-[current]:border-accent @4xl:aria-[current]:font-medium @4xl:aria-[current]:text-foreground";

function useActiveSection(ids: readonly string[]): string {
  const [active, setActive] = useState(ids[0]);
  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const tops = ids.flatMap((id) => {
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
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [ids]);
  return active;
}

export function SectionNav() {
  const active = useActiveSection(TRACKED_IDS);
  return (
    <nav aria-label="Settings sections" className="min-w-0 @4xl:order-2">
      <div className="@4xl:sticky @4xl:top-8">
        <p className="hidden text-overline uppercase text-subtle @4xl:mb-3 @4xl:block">On this page</p>
        <ul className="-mx-1 flex gap-2 overflow-x-auto p-1 @4xl:mx-0 @4xl:flex-col @4xl:gap-0 @4xl:overflow-visible @4xl:border-l @4xl:border-border @4xl:p-0">
          {SECTIONS.map((section) => (
            <li key={section.id} className={cx("shrink-0", section.parent && "@max-4xl:hidden")}>
              <a href={`#${section.id}`} aria-current={active === section.id ? "location" : undefined} className={cx(LINK, section.child && "@4xl:pl-7")}>
                {section.label}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
