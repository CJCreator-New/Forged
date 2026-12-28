import type { ReactNode } from "react";
import { Badge, Button, Card, Icon, cx, type IconName } from "@/components/ui";
import type { LintState } from "@/lib/client/parsers";
import { checksSummary, noteText } from "./helpers";

type RowProps = { icon: IconName; ink: string; text: string };

function Row({ icon, ink, text }: RowProps) {
  return (
    <li className="flex items-start gap-2 text-sm">
      <Icon name={icon} size={16} className={cx("mt-0.5", ink)} />
      <span className="min-w-0 wrap-anywhere text-foreground">{text}</span>
    </li>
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
      <div className="flex items-center justify-between gap-2">
        <h3 id={headingId} className="text-base font-semibold text-foreground">
          Checks
        </h3>
        <Badge tone={passed ? "success" : "danger"} icon={passed ? "check" : "x"}>
          {passed ? "Passed" : "Needs a fix"}
        </Badge>
      </div>
      {hard.length > 0 && (
        <ul id={hardListId} aria-label="Blocking issues" className="mt-3 grid gap-2">
          {hard.map((issue, i) => (
            <Row key={i} icon="circle-x" ink="text-danger-text" text={issue.message} />
          ))}
        </ul>
      )}
      {soft.length > 0 && (
        <ul aria-label="Warnings" className="mt-3 grid gap-2">
          {soft.map((issue, i) => (
            <Row key={i} icon="triangle-alert" ink="text-warning-text" text={issue.message} />
          ))}
        </ul>
      )}
      {notes.length > 0 && (
        <ul aria-label="Notes" className="mt-3 grid gap-2">
          {notes.map((note, i) => (
            <Row key={i} icon="info" ink="text-subtle" text={noteText(note)} />
          ))}
        </ul>
      )}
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
