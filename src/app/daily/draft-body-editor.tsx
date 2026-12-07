import { Button, TextArea } from "@/components/ui";

type DraftBodyEditorProps = {
  name: string;
  body: string;
  editing: boolean;
  copied: boolean;
  onCopy: () => void;
  onToggleEditing: () => void;
  onChange: (body: string) => void;
};

export function DraftBodyEditor({ name, body, editing, copied, onCopy, onToggleEditing, onChange }: DraftBodyEditorProps) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wide text-muted">Draft body</span>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="link" onClick={onCopy} disabled={!body}>
            {copied ? "Copied" : "Copy"}
          </Button>
          <Button type="button" variant="link-nofade" onClick={onToggleEditing}>
            {editing ? "Done editing" : "Edit text"}
          </Button>
        </div>
      </div>
      {editing ? (
        <TextArea look="area-mono" aria-label={`${name} draft body`} value={body} onChange={(e) => onChange(e.target.value)} rows={8} />
      ) : (
        body !== "" && (
          <pre className="whitespace-pre-wrap break-words rounded-lg border border-border bg-background p-3.5 text-sm text-foreground">
            {body}
          </pre>
        )
      )}
    </div>
  );
}
