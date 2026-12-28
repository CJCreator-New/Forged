import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader, PageShell, Skeleton, SkeletonText, cx } from "@/components/ui";
import { loadSwitches } from "../load-switches";
import CarouselFlow from "./carousel-flow";
import { SLIDE_SIZE, STAGE_WELL, WORKBENCH } from "./section";

export const metadata: Metadata = { title: "Carousel" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function pickParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

async function CarouselWithParams({ searchParams }: { searchParams: SearchParams }) {
  const [params, features] = await Promise.all([searchParams, loadSwitches()]);
  const initialDate = pickParam(params.date);
  const initialTopic = pickParam(params.topic);
  const initialAngle = pickParam(params.angle);
  const initialFormat = pickParam(params.format);

  return (
    <CarouselFlow
      key={`${initialDate}|${initialTopic}|${initialAngle}|${initialFormat}`}
      initialDate={initialDate}
      initialTopic={initialTopic}
      initialAngle={initialAngle}
      initialFormat={initialFormat}
      initialFeatures={features}
    />
  );
}

function WorkbenchSkeleton() {
  return (
    <div role="status" aria-label="Loading the carousel studio" className={WORKBENCH}>
      <div className="grid grid-cols-1 gap-3">
        <Skeleton className="h-6 w-32" />
        <div className={STAGE_WELL}>
          <Skeleton className={cx("aspect-4/5", SLIDE_SIZE)} />
        </div>
        <Skeleton className="mx-auto h-10 w-48" />
      </div>
      <div className="grid grid-cols-1 gap-4">
        <Skeleton className="h-14 w-full rounded-xl" />
        <div className="grid gap-6 rounded-xl border border-border bg-surface p-4 sm:p-6">
          <Skeleton className="h-6 w-40" />
          <SkeletonText lines={6} />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
    </div>
  );
}

export default function CarouselPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <PageShell>
      <PageHeader overline="Carousel" title="Carousel slides" lede="Shape a 4:5 slide deck from one angle, then render it as images, all on this computer." />
      <Suspense fallback={<WorkbenchSkeleton />}>
        <CarouselWithParams searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}
