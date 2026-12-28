import type { ReactNode } from "react";
import { Card, Skeleton, cx } from "@/components/ui";

export function SettingsLayout({ nav, children }: { nav: ReactNode; children: ReactNode }) {
  return (
    <div className="@container mt-8">
      <div className="grid gap-8 @4xl:grid-cols-[minmax(0,1fr)_11rem] @4xl:gap-12">
        {nav}
        <div className="grid min-w-0 gap-12 @4xl:order-1">{children}</div>
      </div>
    </div>
  );
}

const CHIP_WIDTHS = ["w-20", "w-20", "w-32", "w-20", "w-16", "w-28"] as const;
const GROUP_ROWS = [5, 5, 3] as const;

function NavSkeleton() {
  return (
    <div className="min-w-0 @4xl:order-2">
      <div className="flex gap-2 overflow-hidden py-1 @4xl:flex-col @4xl:gap-4 @4xl:py-0">
        {CHIP_WIDTHS.map((width, i) => (
          <Skeleton key={i} className={cx("h-8 shrink-0 rounded-full @4xl:h-4 @4xl:rounded-sm", width)} />
        ))}
      </div>
    </div>
  );
}

export function SettingsSkeleton() {
  return (
    <div role="status" aria-label="Loading settings">
      <SettingsLayout nav={<NavSkeleton />}>
        <div className="grid gap-8">
          <div className="grid gap-2">
            <Skeleton className="h-6 w-24" />
            <Skeleton className="h-4 w-72 max-w-full" />
          </div>
          {GROUP_ROWS.map((rows, group) => (
            <div key={group} className="grid gap-3">
              <div className="grid gap-2">
                <Skeleton className="h-5 w-28" />
                <Skeleton className="h-4 w-64 max-w-full" />
              </div>
              <Card className="divide-y divide-border">
                {Array.from({ length: rows }, (_, row) => (
                  <div key={row} className="flex items-center gap-3 px-4 py-4 sm:px-6">
                    <Skeleton className="h-6 w-10 shrink-0 rounded-full" />
                    <div className="grid min-w-0 flex-1 gap-2">
                      <Skeleton className="h-4 w-36" />
                      <Skeleton className="h-3 w-4/5" />
                    </div>
                  </div>
                ))}
              </Card>
            </div>
          ))}
        </div>
      </SettingsLayout>
    </div>
  );
}
