import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";
import { cx } from "./tokens";

export type EmptyStateProps = {
  icon?: IconName;
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
};

export function EmptyState({ icon, title, children, action, className }: EmptyStateProps) {
  return (
    <div className={cx("grid justify-items-start gap-2 rounded-xl border border-dashed border-border-strong p-6", className)}>
      {icon && (
        <span className="mb-1 grid size-9 place-items-center rounded-lg border border-border bg-sunken text-muted">
          <Icon name={icon} />
        </span>
      )}
      <p className="text-base font-semibold text-foreground">{title}</p>
      {children && <div className="max-w-prose text-sm text-muted">{children}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
