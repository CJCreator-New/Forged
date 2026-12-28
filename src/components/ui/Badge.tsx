import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";
import { cx, TONE, type Tone } from "./tokens";

export type BadgeProps = {
  tone?: Tone;
  icon?: IconName;
  wrap?: boolean;
  className?: string;
  children?: ReactNode;
};

export function Badge({ tone = "neutral", icon, wrap, className, children }: BadgeProps) {
  return (
    <span className={cx("inline-flex min-h-5.5 max-w-full items-center gap-1 rounded-full border px-2 text-xs font-medium", wrap ? "py-0.5 wrap-anywhere" : "whitespace-nowrap", TONE[tone].box, TONE[tone].ink, className)}>
      {icon && <Icon name={icon} size={14} />}
      {children}
    </span>
  );
}

export function Kbd({ children }: { children?: ReactNode }) {
  return <kbd className="rounded-sm border border-border bg-sunken px-1.5 py-px font-mono text-overline font-medium text-subtle">{children}</kbd>;
}
