import type { ReactNode } from "react";
import { PageHeader } from "@/components/ui";

export function DailyHeader({ actions }: { actions?: ReactNode }) {
  return (
    <PageHeader
      overline="Daily"
      title="Daily posts"
      lede="One topic in, three channel drafts out. Everything stays on this computer."
      actions={actions}
    />
  );
}

export const STEP_STRIP =
  "-mx-4 mt-6 px-4 py-3 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10 lg:not-short:sticky lg:not-short:top-0 lg:not-short:z-(--z-sticky) lg:not-short:bg-background/90 lg:not-short:backdrop-blur";
