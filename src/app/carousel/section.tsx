import { useState, type HTMLAttributes, type InputHTMLAttributes, type ReactNode, type Ref } from "react";
import { Alert, Button, Card, Segmented } from "@/components/ui";
import type { Opt, RenderGate } from "./options";

export const STAGE_WELL = "grid place-items-center rounded-xl border border-border bg-sunken p-4";
export const SLIDE_SIZE = "w-full max-w-64 @2xl:max-w-[max(14rem,calc((100dvh-20rem)*4/5))]";
export const PREVIEW_STICKY = "top-[calc(var(--topbar)+1.5rem)] lg:top-8 @2xl:not-short:sticky @2xl:not-short:z-(--z-sticky)";
export const GROUP_LABEL = "text-overline uppercase text-subtle";

export function Workbench({ children, ...rest }: Omit<HTMLAttributes<HTMLDivElement>, "className">) {
  return (
    <div {...rest} className="@container mt-8">
      <div className="grid grid-cols-1 gap-8 @2xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] @2xl:items-start @4xl:gap-10">{children}</div>
    </div>
  );
}

type PanelProps = { id: string; title: string; description?: ReactNode; headingRef?: Ref<HTMLHeadingElement>; children: ReactNode };

export function Panel({ id, title, description, headingRef, children }: PanelProps) {
  return (
    <Card as="section" aria-labelledby={id} className="@container grid grid-cols-1 gap-6" pad="p-4 sm:p-6">
      <div>
        <h2 id={id} ref={headingRef} tabIndex={-1} className="w-fit text-lg font-semibold text-foreground">
          {title}
        </h2>
        {description && <p className="mt-0.5 text-meta text-subtle">{description}</p>}
      </div>
      {children}
    </Card>
  );
}

type ChoiceProps<V extends string> = {
  id: string;
  label: string;
  name: string;
  options: readonly Opt<V>[];
  value: V;
  onChange: (value: V) => void;
  disabled?: boolean;
  inline?: boolean;
};

export function Choice<V extends string>({ id, label, name, options, value, onChange, disabled, inline }: ChoiceProps<V>) {
  return (
    <div className={inline ? "grid gap-2 @md:grid-cols-[7rem_minmax(0,1fr)] @md:items-center @md:gap-4" : "grid content-start gap-1.5"}>
      <p id={id} className={inline ? GROUP_LABEL : "text-sm font-medium text-foreground"}>
        {label}
      </p>
      <Segmented
        name={name}
        labelledBy={id}
        fill
        className="@max-3xs:grid-flow-row"
        value={value}
        options={options}
        onChange={onChange}
        disabled={disabled}
      />
    </div>
  );
}

export function FileInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "className">) {
  return (
    <input
      type="file"
      {...props}
      className="block w-full min-w-0 rounded-lg text-sm text-muted file:mr-3 file:min-h-(--control) file:cursor-pointer file:rounded-lg file:border file:border-solid file:border-border-strong file:bg-surface file:px-4 file:text-sm file:font-medium file:text-foreground hover:file:bg-sunken disabled:opacity-60 disabled:file:cursor-not-allowed"
    />
  );
}

type GateNoteProps = { gate: RenderGate; makes: string; disabled: boolean; onTurnOn: () => void; onSave: () => void };

export function GateNote({ gate, makes, disabled, onTurnOn, onSave }: GateNoteProps) {
  const [asked, setAsked] = useState<RenderGate>(gate);
  if (gate !== "on" && gate !== asked) setAsked(gate);
  if (asked === "on") return null;
  const off = asked === "off";
  const request = (
    <Alert mode="bare" role="note" tone="warning" className="col-start-1 row-start-1">
      <span className="flex flex-col items-start gap-2">
        <span className="min-w-0">
          {off ? `Rendering is off. Turn it on to make ${makes}.` : `Rendering is on but not saved yet. Save it to make ${makes}.`}
        </span>
        <Button type="button" variant="secondary" size="sm" disabled={disabled} onClick={off ? onTurnOn : onSave}>
          {off ? "Turn on rendering" : "Save the switch"}
        </Button>
      </span>
    </Alert>
  );
  if (gate !== "on") return request;
  return (
    <div className="grid">
      <div className="invisible col-start-1 row-start-1">{request}</div>
      <Alert mode="bare" tone="success" className="col-start-1 row-start-1">
        Rendering is on. You can make {makes} now.
      </Alert>
    </div>
  );
}

type RetryProps = { message: string; label: string; disabled?: boolean; onRetry?: () => void };

export function ErrorWithRetry({ message, label, disabled, onRetry }: RetryProps) {
  return (
    <span className="flex flex-col items-start gap-2">
      <span className="min-w-0 wrap-break-word">{message}</span>
      {onRetry && (
        <Button type="button" variant="secondary" size="sm" icon="refresh-cw" disabled={disabled} onClick={onRetry}>
          {label}
        </Button>
      )}
    </span>
  );
}
