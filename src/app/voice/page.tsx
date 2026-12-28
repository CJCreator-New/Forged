import { PageHeader, PageShell } from "@/components/ui";
import VoiceFlow from "./voice-flow";

export const metadata = { title: "Voice" };

export default function VoicePage() {
  return (
    <PageShell>
      <PageHeader overline="Voice" title="Voice guide" lede="Every draft is written to this guide, built from three to five samples of your own writing." />
      <VoiceFlow />
    </PageShell>
  );
}
