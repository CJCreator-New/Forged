import { Badge, Button, Disclosure, Icon } from "@/components/ui";
import { checksSummary, type VariantItem } from "./helpers";

type VariantsPanelProps = {
  name: string;
  headingId: string;
  variants: VariantItem[];
  selectedIndex: number | null;
  originalBody?: string | null;
  isBusy: boolean;
  onSelect: (v: VariantItem) => void;
  onRevertOriginal?: () => void;
};

const CARD = "flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-surface p-4 shadow-1";
const CARD_IN_USE = "flex min-w-0 flex-col gap-3 rounded-xl border border-accent bg-accent-soft p-4 forced-colors:outline-2";

export function VariantsPanel({ name, headingId, variants, selectedIndex, originalBody, isBusy, onSelect, onRevertOriginal }: VariantsPanelProps) {
  const hasOriginal = typeof originalBody === "string";
  const originalInUse = selectedIndex === null;
  const originalLead = hasOriginal ? (originalBody.split(/\r?\n/)[0] ?? "") : "";
  return (
    <section aria-labelledby={headingId}>
      <h3 id={headingId} className="text-base font-semibold text-foreground">
        Variants
      </h3>
      <p className="mt-0.5 text-meta text-subtle">Compare with the original and pick the version to keep. You can switch back at any time.</p>
      <ul className="mt-3 grid grid-cols-1 gap-4 @xl:grid-cols-2">
        {hasOriginal && (
          <li key="original" className={originalInUse ? CARD_IN_USE : CARD}>
            <div className="flex min-h-(--control-sm) items-center justify-between gap-2">
              <span className="text-overline uppercase text-subtle">Original</span>
              {originalInUse ? (
                <Badge tone="accent" icon="check">
                  In use
                </Badge>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  aria-label={`Use original draft for ${name}`}
                  onClick={onRevertOriginal}
                  disabled={isBusy || !onRevertOriginal}
                >
                  Use original
                </Button>
              )}
            </div>
            {originalLead && <p className="wrap-anywhere text-base font-medium text-foreground">{originalLead}</p>}
            <p className="text-meta tabular-nums text-subtle">{originalBody.length} characters</p>
            <Disclosure flush summary="Read original in full" className="mt-auto">
              <div className="whitespace-pre-wrap wrap-anywhere text-sm text-foreground">{originalBody}</div>
            </Disclosure>
          </li>
        )}
        {variants.map((v) => {
          const inUse = selectedIndex === v.variant_index;
          const hard = v.lint?.hard ?? [];
          const soft = v.lint?.soft ?? [];
          const lead = v.hook || v.body.split(/\r?\n/)[0] || "";
          return (
            <li key={v.variant_index} className={inUse ? CARD_IN_USE : CARD}>
              <div className="flex min-h-(--control-sm) items-center justify-between gap-2">
                <span className="text-overline uppercase text-subtle">Variant {v.variant_index}</span>
                {inUse ? (
                  <Badge tone="accent" icon="check">
                    In use
                  </Badge>
                ) : (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    aria-label={`Use variant ${v.variant_index} for ${name}`}
                    onClick={() => onSelect(v)}
                    disabled={isBusy}
                  >
                    Use this
                  </Button>
                )}
              </div>
              {lead && <p className="wrap-anywhere text-base font-medium text-foreground">{lead}</p>}
              <p className="text-meta tabular-nums text-subtle">{checksSummary(hard.length, soft.length)}</p>
              {(hard.length > 0 || soft.length > 0) && (
                <ul className="grid gap-1.5">
                  {hard.map((issue, i) => (
                    <li key={`h${i}`} className="flex items-start gap-2 text-meta text-foreground">
                      <Icon name="circle-x" size={14} className="mt-0.5 text-danger-text" />
                      <span className="min-w-0 wrap-anywhere">{issue.message}</span>
                    </li>
                  ))}
                  {soft.map((issue, i) => (
                    <li key={`s${i}`} className="flex items-start gap-2 text-meta text-foreground">
                      <Icon name="triangle-alert" size={14} className="mt-0.5 text-warning-text" />
                      <span className="min-w-0 wrap-anywhere">{issue.message}</span>
                    </li>
                  ))}
                </ul>
              )}
              <Disclosure flush summary={`Read variant ${v.variant_index} in full`} className="mt-auto">
                <div className="whitespace-pre-wrap wrap-anywhere text-sm text-foreground">{v.body}</div>
              </Disclosure>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
