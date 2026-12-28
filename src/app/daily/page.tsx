import type { Metadata } from "next";
import { Suspense } from "react";
import { PageShell } from "@/components/ui";
import { loadSwitches } from "../load-switches";
import DailyFlow from "./daily-flow";
import { DailySkeleton } from "./daily-skeleton";

export const metadata: Metadata = { title: "Daily" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function DailyWithParams({ searchParams }: { searchParams: SearchParams }) {
  const [params, features] = await Promise.all([searchParams, loadSwitches()]);
  const raw = params.topic;
  const initialTopic = (Array.isArray(raw) ? raw[0] : raw ?? "").trim().slice(0, 300);
  return <DailyFlow key={initialTopic} initialTopic={initialTopic} initialFeatures={features} />;
}

export default function DailyPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <PageShell>
      <Suspense fallback={<DailySkeleton />}>
        <DailyWithParams searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}
