import type { ReactNode } from "react";
import { Badge, Button, Card, Icon, StatusText, cls, cx } from "@/components/ui";

type FileCardProps = {
  name: string;
  headingId: string;
  path: string;
  exported: boolean;
  exportPath: string | null;
  lengthNote: string;
  onCopyPath: () => void;
  children?: ReactNode;
};

export function FileCard({ name, headingId, path, exported, exportPath, lengthNote, onCopyPath, children }: FileCardProps) {
  return (
    <Card as="section" aria-labelledby={headingId} pad="p-4">
      <div className="flex min-h-5.5 items-center justify-between gap-2">
        <h3 id={headingId} className="text-base font-semibold text-foreground">
          File
        </h3>
        {exported && (
          <Badge tone="success" icon="check">
            Exported
          </Badge>
        )}
      </div>
      <p className="mt-3 text-meta text-subtle">Saved as</p>
      <div className={cx(cls.well, "mt-1 flex items-center gap-2 py-1 pr-1 pl-3")}>
        <Icon name="file-text" size={16} className="text-subtle" />
        <span className="min-w-0 flex-1 break-all py-1 font-mono text-xs text-muted">content/{path}</span>
        <Button type="button" variant="ghost" size="sm" icon="copy" aria-label={`Copy ${name} file path`} onClick={onCopyPath} />
      </div>
      <p className="mt-3 text-meta text-subtle">
        {exportPath ? (
          <>
            Exported to <span className="break-all font-mono text-xs text-muted">{exportPath}</span>
          </>
        ) : exported ? (
          "Exported earlier."
        ) : (
          "Not exported yet."
        )}
      </p>
      <StatusText size="xs" className="wrap-anywhere not-empty:mt-2">
        {lengthNote}
      </StatusText>
      {children}
    </Card>
  );
}
