import { Skeleton, SkeletonText, cls, cx } from "@/components/ui";
import { DailyHeader, STEP_STRIP } from "./daily-header";

export function DailySkeleton() {
  return (
    <>
      <DailyHeader />
      <div role="status" aria-label="Loading daily posts">
        <div className={STEP_STRIP}>
          <div className="grid auto-cols-fr grid-flow-col gap-2">
            <Skeleton className="h-11 rounded-xl sm:h-14" />
            <Skeleton className="h-11 rounded-xl sm:h-14" />
            <Skeleton className="h-11 rounded-xl sm:h-14" />
          </div>
        </div>
        <div className={cx(cls.card, "mt-3 grid gap-4 p-4 sm:p-6")}>
          <Skeleton className="h-6 w-72 max-w-full" />
          <Skeleton className="h-24 w-full rounded-lg" />
          <SkeletonText lines={2} className="max-w-md" />
        </div>
      </div>
    </>
  );
}
