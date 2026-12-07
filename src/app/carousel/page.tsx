import { Suspense } from "react";
import { loadSwitches } from "../load-switches";
import CarouselFlow from "./carousel-flow";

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

export default function CarouselPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-6xl px-4 py-8 text-foreground focus:outline-none sm:px-6">
      <div className="border-b border-border pb-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-accent-text">Carousel Studio</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">Carousel slides</h1>
        <p className="mt-1 text-sm text-muted">
          Make a slide deck from an angle, preview it live in 4:5, and turn it into images. Everything stays on this
          computer.
        </p>
      </div>
      <Suspense fallback={<p className="mt-8 text-sm text-muted">Loading carousel studio...</p>}>
        <CarouselWithParams searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
