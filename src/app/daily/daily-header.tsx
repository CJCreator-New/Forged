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
  "sticky top-(--topbar) z-(--z-sticky) -mx-4 mt-6 bg-background/90 px-4 py-3 backdrop-blur short:static sm:-mx-6 sm:px-6 lg:top-0 lg:-mx-10 lg:px-10";
