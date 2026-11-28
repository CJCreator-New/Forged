import Link from "next/link";
import VoiceFlow from "./voice-flow";

export default function VoicePage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <Link href="/" className="text-sm text-neutral-600 underline">
        Back to start
      </Link>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">Voice profile</h1>
      <p className="mt-1 text-neutral-600">
        View your saved voice guide or paste 3 to 5 writing samples to generate a new profile.
      </p>
      <VoiceFlow />
    </main>
  );
}
