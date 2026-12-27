import type { ReactNode } from "react";
import { Icon } from "./Icon";
import { cx } from "./tokens";

export type DisclosureProps = {
  summary: ReactNode;
  meta?: ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onToggle?: (open: boolean) => void;
  flush?: boolean;
  className?: string;
  children?: ReactNode;
};

export function Disclosure({ summary, meta, defaultOpen, open, onToggle, flush, className, children }: DisclosureProps) {
  return (
    <details
      open={open ?? defaultOpen}
      onToggle={onToggle ? (e) => onToggle(e.currentTarget.open) : undefined}
      className={cx("group", !flush && "rounded-xl border border-border bg-surface", className)}
    >
      <summary
        className={cx(
          "flex min-h-(--control) list-none items-center gap-2 rounded-xl text-sm font-medium text-foreground hover:text-accent-text [&::-webkit-details-marker]:hidden",
          !flush && "px-4 py-2",
        )}
      >
        <Icon name="chevron-right" size={16} className="text-subtle transition-transform duration-200 group-open:rotate-90" />
        <span className="min-w-0 flex-1">{summary}</span>
        {meta}
      </summary>
      <div className={cx(!flush && "border-t border-border px-4 py-4", flush && "pt-3")}>{children}</div>
    </details>
  );
}
