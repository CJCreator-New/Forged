import Link from "next/link";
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
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <Link href="/" className="text-sm text-neutral-600 underline">
        Back to start
      </Link>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">Carousel slides</h1>
      <p className="mt-1 text-neutral-600">
        Make a slide deck from an angle, then turn it into images. Everything stays on this computer.
      </p>
      <Suspense fallback={<p className="mt-8 text-sm text-neutral-500">Loading carousel studio...</p>}>
        <CarouselWithParams searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
