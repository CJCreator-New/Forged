import type { ReactNode } from "react";
import { Icon } from "./Icon";
import { cx } from "./tokens";

export type Step = {
  id: string;
  label: string;
  detail?: ReactNode;
  state: "done" | "current" | "todo";
  action?: string;
  onSelect?: () => void;
};

export function Stepper({ label, steps }: { label: string; steps: readonly Step[] }) {
  return (
    <div className="@container">
    <ol aria-label={label} className="grid auto-cols-fr grid-flow-col gap-2 @max-3xs:grid-flow-row">
      {steps.map((s, i) => {
        const body = (
          <>
            <span
              aria-hidden="true"
              className={cx(
                "grid size-7 shrink-0 place-items-center rounded-full border text-meta font-semibold tabular-nums",
                s.state === "done" && "border-success-border bg-success-bg text-success-text",
                s.state === "current" && "border-transparent bg-accent text-on-accent",
                s.state === "todo" && "border-border-strong bg-surface text-subtle",
              )}
            >
              {s.state === "done" ? <Icon name="check" size={16} /> : i + 1}
            </span>
            <span className="grid min-w-0">
              <span className={cx("text-sm font-semibold", s.state === "todo" ? "text-muted" : "text-foreground")}>
                <span className="sr-only">{s.state === "done" ? "Completed: " : s.state === "current" ? "Current: " : ""}</span>
                {s.label}
              </span>
              {s.detail && <span title={typeof s.detail === "string" ? s.detail : undefined} className="truncate text-meta text-subtle @max-xl:hidden">{s.detail}</span>}
            </span>
            {s.onSelect && s.action && <span className="ml-auto text-xs font-medium text-subtle @max-xl:hidden">{s.action}</span>}
          </>
        );
        const box = cx(
          "flex min-h-11 w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition-[border-color,box-shadow] @max-xl:gap-2 @max-xl:px-2 @max-xs:@min-3xs:flex-col @max-xs:@min-3xs:items-start @max-xs:@min-3xs:gap-1 @xl:min-h-14",
          s.state === "current" ? "border-accent-line bg-accent-soft shadow-1" : "border-border bg-surface",
        );
        return (
          <li key={s.id} aria-current={s.state === "current" ? "step" : undefined} className="min-w-0">
            {s.onSelect ? (
              <button type="button" onClick={s.onSelect} className={cx(box, "hover:border-border-strong")}>
                {body}
              </button>
            ) : (
              <div className={box}>{body}</div>
            )}
          </li>
        );
      })}
    </ol>
    </div>
  );
}
