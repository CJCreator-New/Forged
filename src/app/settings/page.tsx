import Link from "next/link";
import SettingsFlow from "./settings-flow";

export default function SettingsPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <Link href="/" className="text-sm text-neutral-600 underline">
        Back to start
      </Link>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">Settings</h1>
      <p className="mt-1 text-neutral-600">
        Configure feature switches, inspect local API key status, review task-to-model routing, and monitor session
        search usage.
      </p>
      <SettingsFlow />
    </main>
  );
}
