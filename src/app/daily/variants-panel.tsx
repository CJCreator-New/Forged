import { Button } from "@/components/ui";
import { Bullets } from "./card-header";
import type { VariantItem } from "./helpers";

type VariantsPanelProps = {
  variants: VariantItem[];
  selectedIndex: number | null;
  isBusy: boolean;
  onSelect: (v: VariantItem) => void;
};

export function VariantsPanel({ variants, selectedIndex, isBusy, onSelect }: VariantsPanelProps) {
  return (
    <div className="border-t border-border pt-4">
      <h4 className="text-sm font-medium text-foreground">Variants comparison</h4>
      <div className={`mt-2 grid grid-cols-1 gap-3 ${variants.length >= 3 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
        {variants.map((v) => {
          const isSelected = selectedIndex === v.variant_index;
          const vHard = v.lint?.hard ?? [];
          const vSoft = v.lint?.soft ?? [];
          return (
            <div
              key={v.variant_index}
              className={`flex flex-col justify-between rounded-lg border p-3.5 ${
                isSelected ? "border-accent bg-accent-soft ring-1 ring-accent" : "border-border bg-background"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase text-muted">Variant {v.variant_index}</span>
                  {isSelected && <span className="rounded bg-accent px-2 py-0.5 text-xs font-medium text-white">Selected</span>}
                </div>
                {v.hook && <p className="mt-1.5 text-xs font-medium text-foreground">Hook: {v.hook}</p>}
                <pre className="mt-2 whitespace-pre-wrap break-words rounded border border-border bg-surface p-2.5 text-xs text-foreground">
                  {v.body}
                </pre>
                <div className="mt-2 text-xs">
                  <span className={vHard.length === 0 ? "text-success-text" : "text-danger-text"}>Hard issues: {vHard.length}</span>
                  <span className="text-muted">{" · "}</span>
                  <span className="text-muted">Soft warnings: {vSoft.length}</span>
                </div>
                <Bullets items={vHard.map((i) => i.message)} className="mt-1 list-disc pl-4 text-xs text-danger-text" />
                <Bullets items={vSoft.map((i) => i.message)} className="mt-1 list-disc pl-4 text-xs text-muted" />
              </div>
              <Button
                type="button"
                variant="surface-36-xs-tight"
                className="mt-3"
                onClick={() => onSelect(v)}
                disabled={isBusy || isSelected}
              >
                {isSelected ? "Selected" : "Select variant"}
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
