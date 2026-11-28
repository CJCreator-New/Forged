import Link from "next/link";
import WeekFlow from "./week-flow";

export default function WeekPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8">
      <Link href="/" className="text-sm text-neutral-600 underline">
        Back to start
      </Link>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">Week planner</h1>
      <p className="mt-1 text-neutral-600">
        Turn a campaign brief into a pillar draft and 7 days of LinkedIn, Instagram, and Facebook posts.
      </p>
      <WeekFlow />
    </main>
  );
}
