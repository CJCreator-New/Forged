import { Suspense } from "react";
import { PageHeader, PageShell } from "@/components/ui";
import { loadSwitches } from "../load-switches";
import SettingsFlow from "./settings-flow";
import { SettingsSkeleton } from "./settings-layout";

export const metadata = { title: "Settings" };

async function SettingsWithFeatures() {
  return <SettingsFlow initialFeatures={await loadSwitches()} />;
}

export default function SettingsPage() {
  return (
    <PageShell>
      <PageHeader overline="Workspace" title="Settings" lede="Choose how drafts are written and slides are rendered, and check the keys, models and search usage on this computer." />
      <Suspense fallback={<SettingsSkeleton />}>
        <SettingsWithFeatures />
      </Suspense>
    </PageShell>
  );
}
