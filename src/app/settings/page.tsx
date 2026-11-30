import SettingsFlow from "./settings-flow";

export default function SettingsPage() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 text-[#E2E8F0] sm:px-6">
      <div className="border-b border-[#1E293B] pb-5">
        <p className="text-xs font-medium uppercase tracking-wider text-[#6366F1]">Workspace Configuration</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#E2E8F0]">Settings</h1>
        <p className="mt-1 text-sm text-[#94A3B8]">
          Configure feature switches, inspect local API key status, review task-to-model routing, and monitor session
          search usage.
        </p>
      </div>
      <SettingsFlow />
    </main>
  );
}
