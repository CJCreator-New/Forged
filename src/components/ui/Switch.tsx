import type { ReactNode } from "react";
import { cx } from "./tokens";

export type SwitchProps = {
  id: string;
  on: boolean | null;
  label: ReactNode;
  help?: ReactNode;
  disabled?: boolean;
  onToggle: () => void;
};

export function Switch({ id, on, label, help, disabled, onToggle }: SwitchProps) {
  const checked = on === true;
  return (
    <div className="flex min-h-(--control) items-center gap-2.5">
      <button
        type="button"
        role="switch"
        id={id}
        aria-checked={checked}
        aria-describedby={help ? `${id}-help` : undefined}
        disabled={disabled}
        onClick={onToggle}
        className={cx(
          "relative inline-flex h-6 w-10 shrink-0 items-center rounded-full border transition-colors disabled:opacity-50",
          checked ? "border-accent bg-accent" : "border-border-strong bg-sunken",
        )}
      >
        <span
          className={cx(
            "inline-block size-4 rounded-full shadow-1 transition-transform duration-200 ease-spring",
            checked ? "translate-x-5 bg-on-accent" : "translate-x-1 bg-muted",
          )}
        />
      </button>
      <span className="min-w-0">
        <label htmlFor={id} className="block py-1 text-sm font-medium text-foreground">
          {label}
        </label>
        {help && (
          <span id={`${id}-help`} className="block text-meta text-subtle">
            {help}
          </span>
        )}
      </span>
    </div>
  );
}
