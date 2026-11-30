import VoiceFlow from "./voice-flow";

export default function VoicePage() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight text-[#E2E8F0]">Voice profile</h1>
      <p className="mt-1.5 text-sm text-[#94A3B8]">
        View your saved voice guide or paste 3 to 5 writing samples to generate a new profile.
      </p>
      <VoiceFlow />
    </main>
  );
}
