import WeekFlow from "./week-flow";

export default function WeekPage() {
  return (
    <div className="min-h-full bg-[#0B0F17] text-[#E2E8F0]">
      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
        <header className="border-b border-[#1E293B] pb-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#818CF8]">
            Studio Rail · Week Planner
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#E2E8F0]">
            Week planner
          </h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Turn a campaign brief into a pillar draft and 7 days of LinkedIn, Instagram, and Facebook posts.
          </p>
        </header>
        <WeekFlow />
      </main>
    </div>
  );
}
