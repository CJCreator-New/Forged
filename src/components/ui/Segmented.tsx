import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";
import { cx } from "./tokens";

export type SegmentedOption<V extends string | number> = { value: V; label: ReactNode; icon?: IconName; title?: string };

export type SegmentedProps<V extends string | number> = {
  name: string;
  label?: string;
  labelledBy?: string;
  value: V | null;
  options: readonly SegmentedOption<V>[];
  onChange: (value: V) => void;
  size?: "md" | "sm";
  fill?: boolean;
  disabled?: boolean;
  className?: string;
};

export function Segmented<V extends string | number>({ name, label, labelledBy, value, options, onChange, size = "sm", fill, disabled, className }: SegmentedProps<V>) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-labelledby={labelledBy}
      className={cx("auto-cols-fr grid-flow-col gap-0.5 rounded-lg border border-border bg-sunken p-0.5", fill ? "grid w-full" : "inline-grid", className)}
    >
      {options.map((opt) => (
        <label
          key={opt.value}
          title={opt.title}
          className={cx(
            "relative inline-flex items-center min-w-0 justify-center gap-1.5 wrap-anywhere text-center rounded-md border border-transparent px-3 font-medium text-muted transition-[background-color,color,box-shadow,scale] hover:text-foreground active:scale-98",
            "has-checked:border-border has-checked:bg-surface has-checked:text-foreground has-checked:shadow-1 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus-ring has-disabled:pointer-events-none has-disabled:opacity-50 forced-colors:has-checked:outline-2",
            size === "md" ? "min-h-(--control) text-sm" : "min-h-(--control-sm) text-meta",
          )}
        >
          <input type="radio" name={name} value={opt.value} checked={value === opt.value} disabled={disabled} onChange={() => onChange(opt.value)} className="sr-only" />
          {opt.icon && <Icon name={opt.icon} size={16} />}
          {opt.label}
        </label>
      ))}
    </div>
  );
}
