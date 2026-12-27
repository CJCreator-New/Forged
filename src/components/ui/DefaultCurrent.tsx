import type { ReactNode } from "react";

const TONE = { accent: "text-accent-text", success: "text-success-text", foreground: "text-foreground" } as const;

export type DefaultCurrentProps = {
  def: ReactNode;
  current: ReactNode;
  tone?: keyof typeof TONE;
};

export function DefaultCurrent({ def, current, tone = "accent" }: DefaultCurrentProps) {
  return (
    <span className="text-meta text-subtle">
      Default: <span className="font-mono text-xs text-foreground">{def}</span> · Current:{" "}
      <span className={`font-mono text-xs ${TONE[tone]}`}>{current}</span>
    </span>
  );
}
