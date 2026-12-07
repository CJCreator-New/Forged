import { Suspense } from "react";
import { loadSwitches } from "../load-switches";
import SettingsFlow from "./settings-flow";

async function SettingsWithFeatures() {
  return <SettingsFlow initialFeatures={await loadSwitches()} />;
}

export default function SettingsPage() {
  return (
    <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-5xl px-4 py-8 text-foreground focus:outline-none sm:px-6">
      <div className="border-b border-border pb-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-accent-text">Workspace Configuration</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">Settings</h1>
        <p className="mt-1 text-sm text-muted">
          Configure feature switches, inspect local API key status, review task-to-model routing, and monitor session
          search usage.
        </p>
      </div>
      <Suspense fallback={<p className="mt-6 text-sm text-muted">Loading settings...</p>}>
        <SettingsWithFeatures />
      </Suspense>
    </main>
  );
}
