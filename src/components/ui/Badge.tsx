import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";
import { cx, TONE, type Tone } from "./tokens";

export type BadgeProps = {
  tone?: Tone;
  icon?: IconName;
  className?: string;
  children?: ReactNode;
};

export function Badge({ tone = "neutral", icon, className, children }: BadgeProps) {
  return (
    <span className={cx("inline-flex min-h-5.5 max-w-full items-center gap-1 whitespace-nowrap rounded-full border px-2 text-xs font-medium", TONE[tone].box, TONE[tone].ink, className)}>
      {icon && <Icon name={icon} size={14} />}
      {children}
    </span>
  );
}

export function Kbd({ children }: { children?: ReactNode }) {
  return <kbd className="rounded-sm border border-border bg-sunken px-1.5 py-px font-mono text-overline font-medium text-subtle">{children}</kbd>;
}
