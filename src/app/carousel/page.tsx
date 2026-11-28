import Link from "next/link";
import CarouselFlow from "./carousel-flow";

export default function CarouselPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <Link href="/" className="text-sm text-neutral-600 underline">
        Back to start
      </Link>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">Carousel slides</h1>
      <p className="mt-1 text-neutral-600">
        Make a slide deck from an angle, then turn it into images. Everything stays on this computer.
      </p>
      <CarouselFlow />
    </main>
  );
}
