import { Suspense } from "react";
import { loadSwitches } from "../load-switches";
import DailyFlow from "./daily-flow";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function DailyWithParams({ searchParams }: { searchParams: SearchParams }) {
  const [params, features] = await Promise.all([searchParams, loadSwitches()]);
  const raw = params.topic;
  const initialTopic = (Array.isArray(raw) ? raw[0] : raw ?? "").trim().slice(0, 300);
  return <DailyFlow key={initialTopic} initialTopic={initialTopic} initialFeatures={features} />;
}

export default function DailyPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-5xl px-5 py-8 focus:outline-none md:px-8">
      <header className="border-b border-border pb-5">
        <p className="text-xs font-semibold uppercase tracking-widest text-accent-text">Studio Rail · Daily</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">Daily posts</h1>
        <p className="mt-1 text-sm text-muted">
          Type a topic, pick an angle, and get one draft each for LinkedIn, Instagram and Facebook.
        </p>
      </header>
      <Suspense fallback={<p className="mt-8 text-sm text-muted">Loading daily studio…</p>}>
        <DailyWithParams searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
