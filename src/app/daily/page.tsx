import { Suspense } from "react";
import DailyFlow from "./daily-flow";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function DailyWithParams({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const raw = params.topic;
  const initialTopic = (Array.isArray(raw) ? raw[0] : raw ?? "").trim().slice(0, 300);
  return <DailyFlow key={initialTopic} initialTopic={initialTopic} />;
}

export default function DailyPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="mx-auto w-full max-w-5xl px-5 py-8 md:px-8">
      <header className="border-b border-[#1E293B] pb-5">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#818CF8]">Studio Rail · Daily</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#E2E8F0]">Daily posts</h1>
        <p className="mt-1 text-sm text-[#94A3B8]">
          Type a topic, pick an angle, and get one draft each for LinkedIn, Instagram and Facebook.
        </p>
      </header>
      <Suspense fallback={<p className="mt-8 text-sm text-[#94A3B8]">Loading daily studio…</p>}>
        <DailyWithParams searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
