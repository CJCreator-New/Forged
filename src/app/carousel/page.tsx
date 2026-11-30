import { Suspense } from "react";
import CarouselFlow from "./carousel-flow";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function pickParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

async function CarouselWithParams({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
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
    />
  );
}

export default function CarouselPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 text-[#E2E8F0] sm:px-6">
      <div className="border-b border-[#1E293B] pb-5">
        <p className="text-xs font-medium uppercase tracking-wider text-[#6366F1]">Carousel Studio</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#E2E8F0]">Carousel slides</h1>
        <p className="mt-1 text-sm text-[#94A3B8]">
          Make a slide deck from an angle, preview it live in 4:5, and turn it into images. Everything stays on this
          computer.
        </p>
      </div>
      <Suspense fallback={<p className="mt-8 text-sm text-[#94A3B8]">Loading carousel studio...</p>}>
        <CarouselWithParams searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
