import type { KeyboardEvent, ReactNode } from "react";
import { cx } from "./tokens";

export type TabItem<T extends string> = { id: T; label: ReactNode; meta?: ReactNode; disabled?: boolean };

export type TabsProps<T extends string> = {
  idBase: string;
  label: string;
  tabs: readonly TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  fill?: boolean;
  className?: string;
};

export const tabId = (idBase: string, id: string) => `${idBase}-tab-${id}`;
export const panelId = (idBase: string, id: string) => `${idBase}-panel-${id}`;

export function tabPanelProps(idBase: string, id: string) {
  return { role: "tabpanel" as const, id: panelId(idBase, id), "aria-labelledby": tabId(idBase, id), tabIndex: 0 };
}

export function nextTab<T extends string>(tabs: readonly TabItem<T>[], current: T, key: string): T | null {
  const enabled = tabs.filter((t) => !t.disabled);
  const at = enabled.findIndex((t) => t.id === current);
  if (enabled.length === 0) return null;
  if (key === "Home") return enabled[0].id;
  if (key === "End") return enabled[enabled.length - 1].id;
  if (key === "ArrowRight") return enabled[(at + 1) % enabled.length].id;
  if (key === "ArrowLeft") return enabled[(at - 1 + enabled.length) % enabled.length].id;
  return null;
}

export function Tabs<T extends string>({ idBase, label, tabs, value, onChange, fill, className }: TabsProps<T>) {
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const next = nextTab(tabs, value, e.key);
    if (next === null) return;
    e.preventDefault();
    onChange(next);
    document.getElementById(tabId(idBase, next))?.focus();
  }
  return (
    <div
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cx("relative max-w-full auto-cols-fr grid-flow-col gap-1 overflow-x-auto rounded-xl border border-border bg-sunken p-1", fill ? "grid w-full" : "inline-grid", className)}
    >
      {tabs.map((t) => {
        const selected = t.id === value;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={tabId(idBase, t.id)}
            aria-selected={selected}
            aria-controls={panelId(idBase, t.id)}
            tabIndex={selected ? 0 : -1}
            disabled={t.disabled}
            onClick={() => onChange(t.id)}
            className={cx(
              "inline-flex min-h-(--control) items-center justify-center gap-2 whitespace-nowrap rounded-lg border px-4 text-sm transition-[background-color,color,box-shadow] disabled:opacity-50",
              selected
                ? "border-border bg-surface font-semibold text-foreground shadow-1 forced-colors:outline-2"
                : "border-transparent font-medium text-muted hover:text-foreground",
            )}
          >
            {t.label}
            {t.meta}
          </button>
        );
      })}
    </div>
  );
}
