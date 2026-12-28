"use client";

import { StatusText } from "@/components/ui";
import type { SwitchRow } from "@/lib/features/switches";
import { KeysSection, ModelsSection, UsageSection } from "./details-sections";
import { FeaturesSection } from "./features-section";
import { SectionNav } from "./section-nav";
import { SettingsLayout } from "./settings-layout";
import { useFeatureForm } from "./use-feature-form";
import { useSettingsDetails } from "./use-settings-details";

export default function SettingsFlow({ initialFeatures }: { initialFeatures: SwitchRow[] | null }) {
  const features = useFeatureForm(initialFeatures);
  const details = useSettingsDetails();
  const waiting = details.phase === "loading" || details.phase === "retrying";

  return (
    <SettingsLayout nav={<SectionNav />}>
      <StatusText className="sr-only">{waiting ? "Loading key status, model routes and search usage…" : ""}</StatusText>
      <FeaturesSection f={features} />
      <KeysSection state={details} />
      <ModelsSection state={details} />
      <UsageSection state={details} />
    </SettingsLayout>
  );
}
