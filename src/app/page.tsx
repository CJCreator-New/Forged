import type { Metadata } from "next";
import { Icon, PageHeader, PageShell } from "@/components/ui";
import { QuickStart } from "./home/quick-start";
import { Readiness } from "./home/readiness";
import { Workflows } from "./home/workflows";

export const metadata: Metadata = { title: { absolute: "Studio · Postline" } };

export default function Home() {
  return (
    <PageShell>
      <PageHeader overline="Studio" title="What will you post today?" lede="One topic becomes three angles, then a draft for each channel." />
      <div className="@container mt-8 grid grid-cols-1 gap-10">
        <QuickStart />
        <Readiness />
        <Workflows />
        <p className="flex items-start gap-2 border-t border-border pt-4 text-meta text-subtle">
          <span className="flex h-5 shrink-0 items-center">
            <Icon name="lock" size={14} />
          </span>
          <span>
            Everything stays in <code className="text-xs text-muted">content/</code> on this machine.
          </span>
        </p>
      </div>
    </PageShell>
  );
}
