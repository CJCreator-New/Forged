import WeekFlow from "./week-flow";

export default function WeekPage() {
  return (
    <div className="min-h-full bg-background text-foreground">
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-6xl px-4 py-8 focus:outline-none sm:px-6">
        <header className="border-b border-border pb-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-accent-text">
            Studio Rail · Week Planner
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">
            Week planner
          </h1>
          <p className="mt-1 text-sm text-muted">
            Turn a campaign brief into a pillar draft and 7 days of LinkedIn, Instagram, and Facebook posts.
          </p>
        </header>
        <WeekFlow />
      </main>
    </div>
  );
}
