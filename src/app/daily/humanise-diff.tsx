import { cls, cx } from "@/components/ui";
import { diffLineClass, diffLineMark, diffLineWord, type BodyDiff } from "./result-card-model";
import { computeLineDiff } from "./helpers";

const LABEL = "text-overline uppercase text-subtle";

export function HumaniseDiff({ diff }: { diff: BodyDiff }) {
  const lines = computeLineDiff(diff.before, diff.after);
  return (
    <div className="grid gap-6">
      <div className="grid gap-4 sm:grid-cols-2">
        {(
          [
            ["Before", diff.before],
            ["After", diff.after],
          ] as const
        ).map(([label, text]) => (
          <section key={label} aria-label={label} className="min-w-0">
            <h3 className={LABEL}>{label}</h3>
            <div className={cx(cls.well, "mt-1.5 whitespace-pre-wrap wrap-anywhere p-3 text-sm text-foreground")}>{text}</div>
          </section>
        ))}
      </div>
      {lines.length > 0 && (
        <section aria-label="Line diff" className="min-w-0">
          <h3 className={LABEL}>Line diff</h3>
          <ul className={cx(cls.well, "mt-1.5 grid gap-px p-2 text-sm")}>
            {lines.map((line, idx) => (
              <li key={idx} className={cx("flex gap-2 rounded-sm px-2 py-0.5", diffLineClass(line.type))}>
                <span aria-hidden="true" className="w-3 shrink-0 select-none text-center font-semibold">
                  {diffLineMark(line.type)}
                </span>
                <span className="min-w-0 whitespace-pre-wrap wrap-anywhere">
                  <span className="sr-only">{diffLineWord(line.type)}</span>
                  {line.text === "" ? " " : line.text}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {diff.changes.length > 0 && (
        <section aria-label="Changes" className="min-w-0">
          <h3 className={LABEL}>Changes</h3>
          <ul className="mt-1.5 grid list-disc gap-1 pl-5 text-sm text-muted">
            {diff.changes.map((change, i) => (
              <li key={i} className="wrap-anywhere">
                {change}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
