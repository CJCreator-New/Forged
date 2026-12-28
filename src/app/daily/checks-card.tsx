import type { ReactNode } from "react";
import { Badge, Button, Card, Icon, cx, type IconName } from "@/components/ui";
import type { LintState } from "@/lib/client/parsers";
import { checksSummary, noteText } from "./helpers";

type RowsProps = { label: string; id?: string; icon: IconName; ink: string; items: string[] };

function Rows({ label, id, icon, ink, items }: RowsProps) {
  if (items.length === 0) return null;
  return (
    <div role="group" aria-label={label} className="mt-3">
      <ul id={id} className="grid grid-cols-1 gap-2">
        {items.map((text, i) => (
          <li key={i} className="flex items-start gap-2 text-sm">
            <Icon name={icon} size={16} className={cx("mt-0.5", ink)} />
            <span className="min-w-0 wrap-anywhere text-foreground">{text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

type ChecksCardProps = {
  name: string;
  headingId: string;
  lint: LintState;
  hardListId: string;
  notes: string[];
  checking: boolean;
  disabled: boolean;
  onRelint: () => void;
  status?: ReactNode;
  children?: ReactNode;
};

export function ChecksCard({ name, headingId, lint, hardListId, notes, checking, disabled, onRelint, status, children }: ChecksCardProps) {
  const { hard, soft, passed } = lint;
  return (
    <Card as="section" aria-labelledby={headingId} pad="p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={headingId} className="text-base font-semibold text-foreground">
          Checks
        </h3>
        <Badge tone={passed ? "success" : "danger"} icon={passed ? "check" : "x"}>
          {passed ? "Passed" : "Needs a fix"}
        </Badge>
      </div>
      <Rows label="Blocking issues" id={hardListId} icon="circle-x" ink="text-danger-text" items={hard.map((issue) => issue.message)} />
      <Rows label="Warnings" icon="triangle-alert" ink="text-warning-text" items={soft.map((issue) => issue.message)} />
      <Rows label="Notes" icon="info" ink="text-subtle" items={notes.map(noteText)} />
      <p className="mt-3 text-meta tabular-nums text-subtle">{checksSummary(hard.length, soft.length)}</p>
      <div className="mt-1 -mb-1.5 flex flex-wrap items-center gap-x-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          icon="refresh-cw"
          className="-ml-3"
          aria-label={`Check ${name} draft again`}
          onClick={onRelint}
          loading={checking}
          disabled={disabled}
        >
          Check again
        </Button>
        {status}
      </div>
      {children}
    </Card>
  );
}
