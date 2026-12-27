import { cx } from "./tokens";

export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cx("skeleton block", className)} />;
}

const WIDTHS = ["w-11/12", "w-full", "w-2/3", "w-5/6", "w-3/4"] as const;

export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <span aria-hidden="true" className={cx("grid gap-2.5", className)}>
      {Array.from({ length: lines }, (_, i) => (
        <span key={i} className={cx("skeleton block h-3", WIDTHS[i % WIDTHS.length])} />
      ))}
    </span>
  );
}

export function SkeletonPage({ label = "Loading" }: { label?: string }) {
  return (
    <div role="status" aria-label={label} className="grid gap-6">
      <div className="grid gap-3">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-9 w-64 max-w-full" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-4 rounded-xl border border-border bg-surface p-6">
        <SkeletonText lines={4} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-border bg-surface p-6">
          <SkeletonText lines={3} />
        </div>
        <div className="rounded-xl border border-border bg-surface p-6">
          <SkeletonText lines={3} />
        </div>
      </div>
    </div>
  );
}
