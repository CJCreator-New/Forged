import { PageShell, SkeletonPage } from "@/components/ui";

export default function Loading() {
  return (
    <PageShell>
      <SkeletonPage label="Loading screen" />
    </PageShell>
  );
}
