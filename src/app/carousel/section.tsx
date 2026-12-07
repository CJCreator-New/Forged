import type { ReactNode } from "react";
import { Card, RadioCards } from "@/components/ui";
import type { Opt } from "./options";

export function Radios<V extends string>(p: { legend: string; name: string; options: Opt<V>[]; value: V; onChange: (v: V) => void; disabled?: boolean }) {
  return (
    <fieldset className="min-w-0">
      <legend className="text-xs font-medium uppercase tracking-wider text-muted">{p.legend}</legend>
      <RadioCards look="card" className="mt-2 flex flex-wrap gap-2" {...p} />
    </fieldset>
  );
}

export function Section({ id, title, side, children }: { id: string; title: string; side?: ReactNode; children: ReactNode }) {
  const h = <h2 id={id} className="text-base font-semibold text-foreground">{title}</h2>;
  return (
    <Card as="section" aria-labelledby={id} pad="p-5">
      {side ? <div className="flex flex-wrap items-center justify-between gap-2">{h}{side}</div> : h}
      {children}
    </Card>
  );
}
