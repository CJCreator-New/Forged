import { Button, TextArea } from "@/components/ui";

type DraftHeaderProps = {
  name: string;
  headingId: string;
  meta: string;
  canCopy: boolean;
  copied: boolean;
  editing: boolean;
  saving: boolean;
  doneDisabled: boolean;
  hasDiff: boolean;
  onCopy: () => void;
  onToggleEditing: () => void;
  onShowDiff: () => void;
};

export function DraftHeader(props: DraftHeaderProps) {
  const { name, headingId, meta, canCopy, copied, editing, saving, doneDisabled, hasDiff } = props;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
      <h3 id={headingId} className="min-w-0 wrap-anywhere text-base font-semibold text-foreground">
        {name} draft
      </h3>
      <div className="-my-2 -mr-2 ml-auto flex max-w-full flex-wrap items-center justify-end">
        {hasDiff && (
          <Button type="button" variant="ghost" icon="history" aria-label={`Compare ${name} draft with the text before humanise`} onClick={props.onShowDiff}>
            <span className="max-sm:sr-only">Compare</span>
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          icon={copied ? "check" : "copy"}
          aria-label={copied ? `Copied ${name} draft` : `Copy ${name} draft`}
          onClick={props.onCopy}
          disabled={!canCopy}
        >
          <span className="max-sm:sr-only">{copied ? "Copied" : "Copy"}</span>
        </Button>
        <Button
          type="button"
          variant="ghost"
          icon={editing ? "check" : "pencil"}
          loading={saving}
          aria-label={editing ? `Done editing ${name} draft` : `Edit ${name} draft`}
          onClick={props.onToggleEditing}
          disabled={doneDisabled}
        >
          <span className="max-sm:sr-only">{editing ? "Done" : "Edit"}</span>
        </Button>
      </div>
      <p className="w-full text-meta tabular-nums text-subtle">{meta}</p>
    </div>
  );
}

type DraftBodyProps = { name: string; body: string; editing: boolean; busy: boolean; onChange: (body: string) => void };

export function DraftBody({ name, body, editing, busy, onChange }: DraftBodyProps) {
  if (editing) {
    return (
      <TextArea
        autoFocus
        aria-label={`${name} draft body`}
        className="field-sizing-content min-h-40"
        append="read-only:bg-sunken"
        readOnly={busy}
        value={body}
        onChange={(e) => onChange(e.target.value)}
        rows={8}
      />
    );
  }
  if (body === "") return <p className="text-sm text-subtle">This draft is empty. Select Edit to add text.</p>;
  return <div className="max-w-[68ch] whitespace-pre-wrap wrap-anywhere text-read text-foreground">{body}</div>;
}
