import { Bullets } from "./card-header";
import { CAP, diffLineClass, diffLineMark, type BodyDiff } from "./result-card-model";
import { computeLineDiff } from "./helpers";

export function HumaniseDiff({ diff }: { diff: BodyDiff }) {
  const diffLines = computeLineDiff(diff.before, diff.after);
  return (
    <div className="rounded-lg border border-border bg-background p-3.5">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-sm font-medium text-foreground">Humanise before vs after</h4>
      </div>
      <div className="mt-2 grid grid-cols-1 gap-3 md:grid-cols-2">
        {(
          [
            ["Before", diff.before],
            ["After", diff.after],
          ] as const
        ).map(([label, text]) => (
          <div key={label}>
            <p className={CAP}>{label}</p>
            <pre className="mt-1 whitespace-pre-wrap break-words rounded-lg border border-border bg-surface p-2.5 text-xs text-foreground">
              {text}
            </pre>
          </div>
        ))}
      </div>
      {diffLines.length > 0 && (
        <div className="mt-3">
          <p className={CAP}>Line diff</p>
          <div className="mt-1 max-h-48 overflow-y-auto rounded-lg border border-border bg-surface p-2 font-mono text-xs">
            {diffLines.map((line, idx) => (
              <div key={idx} className={diffLineClass(line.type)}>
                <span className="mr-2 select-none font-semibold">{diffLineMark(line.type)}</span>
                {line.text === "" ? " " : line.text}
              </div>
            ))}
          </div>
        </div>
      )}
      {diff.changes.length > 0 && (
        <div className="mt-3">
          <p className={CAP}>Changes</p>
          <Bullets items={diff.changes} className="mt-1 list-disc pl-5 text-xs text-muted" />
        </div>
      )}
    </div>
  );
}
