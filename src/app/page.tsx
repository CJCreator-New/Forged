import Link from "next/link";

const WORKFLOW_LINKS = [
  {
    href: "/daily",
    title: "Daily",
    subtitle: "Topic to angles to 3-channel drafts",
    description: "Turn one topic into angles, pick one, and draft LinkedIn, Instagram, and Facebook posts.",
  },
  {
    href: "/week",
    title: "Week",
    subtitle: "Campaign brief to 21 posts + performance",
    description: "Build a pillar draft, generate a 7-day × 3-channel schedule, log reach, and export ZIP.",
  },
  {
    href: "/carousel",
    title: "Carousel",
    subtitle: "Slide decks, themes, and PNG/PDF render",
    description: "Generate slide outlines, customize themes and styling, and render decks locally.",
  },
  {
    href: "/voice",
    title: "Voice",
    subtitle: "Writing style profile (voice.md)",
    description: "Paste 3 to 5 writing samples or edit your voice guide used across all drafts.",
  },
  {
    href: "/settings",
    title: "Settings",
    subtitle: "Feature switches, keys, and models",
    description: "Toggle optional features, verify local API key status, and inspect model routing.",
  },
] as const;

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-4xl flex-col justify-center gap-6 px-4 py-10">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Postline</h1>
        <p className="mt-2 text-neutral-600">
          Your personal content studio. Everything is stored locally on this computer.
        </p>
      </div>

      <nav aria-label="Workflow navigation" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {WORKFLOW_LINKS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="flex flex-col justify-between rounded-md border bg-white p-4 transition-colors hover:bg-neutral-50"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-neutral-900">{item.title}</h2>
                <span className="text-xs text-neutral-400">Open</span>
              </div>
              <p className="mt-1 text-xs font-medium text-neutral-600">{item.subtitle}</p>
              <p className="mt-2 text-sm text-neutral-600">{item.description}</p>
            </div>
          </Link>
        ))}
      </nav>
    </main>
  );
}
