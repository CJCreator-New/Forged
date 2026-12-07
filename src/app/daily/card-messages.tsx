import { Alert, StatusText } from "@/components/ui";

type CardMessagesProps = {
  error: string;
  humaniseNote: string;
  lengthNote: string;
  variantNote: string;
  status: string;
  exportPath: string | null;
};

export function CardMessages({ error, humaniseNote, lengthNote, variantNote, status, exportPath }: CardMessagesProps) {
  return (
    <>
      <Alert mode="bare" pad="p-2.5">
        {error}
      </Alert>
      <Alert mode="bare" role="status" tone="warning" pad="p-2.5">
        {humaniseNote}
      </Alert>
      {lengthNote && <StatusText size="xs">{lengthNote}</StatusText>}
      <Alert mode="bare" role="status" tone="neutral" pad="p-2.5">
        {variantNote}
      </Alert>
      {status && (
        <StatusText size="xs" ink="success">
          {status}
        </StatusText>
      )}
      {exportPath && (
        <p className="text-xs text-muted">
          Exported file: <code className="text-foreground">{exportPath}</code>
        </p>
      )}
    </>
  );
}
