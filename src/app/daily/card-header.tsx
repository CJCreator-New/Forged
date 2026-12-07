import type { LintState } from "@/lib/client/parsers";
import { MUTED_PILL, TONE } from "./result-card-model";
import { noteText, type PostLength } from "./helpers";

export function Bullets({ items, className, id }: { items: string[]; className: string; id?: string }) {
  if (items.length === 0) return null;
  return (
    <ul id={id} className={className}>
      {items.map((t, i) => (
        <li key={i}>{t}</li>
      ))}
    </ul>
  );
}

type CardHeaderProps = {
  name: string;
  hasPath: boolean;
  activeLength: PostLength;
  charCount: number;
  reviewRequired: boolean;
  reviewed: boolean;
  exported: boolean;
  passed: boolean;
};

export function CardHeader({ name, hasPath, activeLength, charCount, reviewRequired, reviewed, exported, passed }: CardHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold text-foreground">{name}</h3>
        <span className={`${MUTED_PILL} text-muted`}>{activeLength}</span>
        {hasPath && <span className={`${MUTED_PILL} tabular-nums text-muted`}>{charCount} chars</span>}
        {reviewRequired && (
          <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${reviewed ? TONE.ok : TONE.warn}`}>
            {reviewed ? "Reviewed" : "Needs review"}
          </span>
        )}
        {exported && (
          <span className="rounded-full border border-accent/40 bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent-text">
            Exported
          </span>
        )}
      </div>
      {hasPath && (
        <p className={`rounded-full border px-2.5 py-0.5 text-xs ${passed ? TONE.ok : TONE.bad}`}>
          Check result:{" "}
          <strong className={passed ? "text-success-text" : "text-danger-text"}>{passed ? "Passed" : "Needs a fix"}</strong>
        </p>
      )}
    </div>
  );
}

type LintSummaryProps = { path: string; lint: LintState; hardListId: string; notes: string[] };

export function LintSummary({ path, lint, hardListId, notes }: LintSummaryProps) {
  return (
    <>
      {path === "" ? (
        <p className="mt-2 text-sm text-danger-text">This draft could not be made.</p>
      ) : (
        <>
          <Bullets id={hardListId} items={lint.hard.map((i) => i.message)} className="mt-3 list-disc space-y-1 pl-5 text-sm text-danger-text" />
          <Bullets items={lint.soft.map((i) => i.message)} className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted" />
          <p className="mt-2 text-xs text-muted">Saved as content/{path}</p>
        </>
      )}

      <Bullets items={notes.map(noteText)} className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted" />
    </>
  );
}
