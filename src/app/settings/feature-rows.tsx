import type { ReactNode } from "react";
import { Card, Disclosure, Icon, SectionHeader, Switch } from "@/components/ui";
import { onOff } from "./features";

export function KeyName({ children }: { children: string }) {
  return <span className="font-mono text-xs font-normal text-subtle">({children})</span>;
}

export function UnsavedMark({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <span className="ml-2 inline-flex items-center gap-1 align-middle text-xs font-medium whitespace-nowrap text-warning-text">
      <Icon name="circle-dot" size={14} />
      Unsaved
    </span>
  );
}

export function FeatureGroup({ id, title, description, children }: { id: string; title: ReactNode; description: string; children: ReactNode }) {
  return (
    <div id={id} className="grid scroll-mt-4 gap-3">
      <SectionHeader as="h3" title={<span id={`${id}-title`}>{title}</span>} description={description} />
      <Card role="group" aria-labelledby={`${id}-title`} className="@container divide-y divide-border">
        {children}
      </Card>
    </div>
  );
}

export type SwitchRowProps = {
  id: string;
  label: string;
  description: string;
  def: boolean;
  on: boolean;
  dirty: boolean;
  disabled: boolean;
  onToggle: () => void;
};

export function SwitchRow({ id, label, description, def, on, dirty, disabled, onToggle }: SwitchRowProps) {
  return (
    <div className="px-4 py-3 @2xl:px-6">
      <Switch
        id={id}
        on={on}
        disabled={disabled}
        onToggle={onToggle}
        label={
          <>
            {label}
            <span aria-hidden="true">
              <UnsavedMark show={dirty} />
            </span>
          </>
        }
        help={
          <>
            {description} {onOff(def)} by default.
            {dirty && <span className="sr-only"> Unsaved change.</span>}
          </>
        }
      />
    </div>
  );
}

export type RowTitleProps = { titleId: string; title: string; keyName: string; dirty: boolean };

export function RowTitle({ titleId, title, keyName, dirty }: RowTitleProps) {
  return (
    <span className="text-sm font-medium text-foreground">
      <span id={titleId}>
        {title} <KeyName>{keyName}</KeyName>
      </span>
      <UnsavedMark show={dirty} />
    </span>
  );
}

export function ChoiceRow({ description, children, ...title }: RowTitleProps & { description: string; children: ReactNode }) {
  return (
    <div className="grid gap-3 px-4 py-4 @2xl:grid-cols-[minmax(0,1fr)_auto] @2xl:items-center @2xl:gap-6 @2xl:px-6">
      <div className="grid min-w-0 gap-0.5">
        <RowTitle {...title} />
        <span className="text-meta text-subtle">{description}</span>
      </div>
      {children}
    </div>
  );
}

export function StackRow({ description, children, ...title }: RowTitleProps & { description: string; children: ReactNode }) {
  return (
    <div className="grid gap-3 px-4 py-4 @2xl:px-6">
      <div className="grid min-w-0 gap-0.5">
        <RowTitle {...title} />
        <span className="text-meta text-subtle">{description}</span>
      </div>
      {children}
    </div>
  );
}

export function DisclosureRow({ summary, children, ...title }: RowTitleProps & { summary: string; children: ReactNode }) {
  return (
    <div className="px-4 py-2 @2xl:px-6">
      <Disclosure
        flush
        summary={
          <span className="grid gap-0.5 py-1">
            <RowTitle {...title} />
            <span className="text-meta font-normal text-subtle">{summary}</span>
          </span>
        }
      >
        <div role="group" aria-labelledby={title.titleId} className="grid gap-4 pb-3 @md:pl-6">
          {children}
        </div>
      </Disclosure>
    </div>
  );
}
