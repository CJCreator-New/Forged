import type { ReactNode } from "react";

export type SwitchProps = {
  id: string;
  /** null while loading: renders off. */
  on: boolean | null;
  label: ReactNode;
  disabled?: boolean;
  onToggle: () => void;
};

/** daily-flow.tsx:340-363 and 365-388. */
export function Switch({ id, on, label, disabled, onToggle }: SwitchProps) {
  const checked = on === true;
  return (
    <div className="flex min-h-[36px] items-center gap-2">
      <button
        type="button"
        role="switch"
        id={id}
        aria-checked={checked}
        disabled={disabled}
        onClick={onToggle}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:cursor-not-allowed disabled:opacity-50 ${
          checked ? "border-accent bg-accent" : "border-border-strong bg-background"
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
            checked ? "translate-x-5 bg-white" : "translate-x-1 bg-muted"
          }`}
        />
      </button>
      <label htmlFor={id} className="cursor-pointer py-1 text-xs font-medium text-foreground">
        {label}
      </label>
    </div>
  );
}
