"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV_ITEMS = [
  { href: "/daily", label: "Daily" },
  { href: "/week", label: "Week" },
  { href: "/carousel", label: "Carousel" },
  { href: "/voice", label: "Voice" },
  { href: "/settings", label: "Settings" },
] as const;

export default function Nav() {
  const pathname = usePathname() ?? "/";

  return (
    <header className="border-b border-neutral-200 bg-white">
      <nav
        aria-label="Main navigation"
        className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-3"
      >
        <Link
          href="/"
          className="text-base font-semibold tracking-tight text-neutral-900 hover:text-neutral-700"
        >
          Postline
        </Link>

        <ul className="flex flex-wrap items-center gap-1 sm:gap-1.5">
          {NAV_ITEMS.map(({ href, label }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-block rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                    active
                      ? "bg-neutral-900 text-white"
                      : "text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900"
                  }`}
                >
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </header>
  );
}
