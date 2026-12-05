import type { ReactNode } from "react";

const TONE = { accent: "text-accent-text", success: "text-success-text", foreground: "text-foreground" } as const;

export type DefaultCurrentProps = {
  def: ReactNode;
  current: ReactNode;
  /** "accent" for values (settings-flow.tsx:520 and 5 more); booleans use saved ? "success" : "foreground" (settings-flow.tsx:507). */
  tone?: keyof typeof TONE;
};

export function DefaultCurrent({ def, current, tone = "accent" }: DefaultCurrentProps) {
  return (
    <span className="text-xs text-muted">
      Default: <span className="font-mono text-foreground">{def}</span> · Current:{" "}
      <span className={`font-mono ${TONE[tone]}`}>{current}</span>
    </span>
  );
}
