import { Alert, Button, StatusText } from "@/components/ui";

type CardErrorProps = { message: string; onRetry?: () => void; disabled?: boolean; size?: "sm" | "xs" };

export function CardError({ message, onRetry, disabled, size = "xs" }: CardErrorProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-2">
      <Alert mode="live" size={size} className="min-w-0 flex-1 basis-48 not-empty:mt-3">
        {message}
      </Alert>
      {message !== "" && onRetry && (
        <Button type="button" variant="secondary" size="sm" icon="rotate-ccw" className="mt-3" onClick={onRetry} disabled={disabled}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function CardStatus({ message }: { message: string }) {
  return (
    <StatusText size="xs" ink="success" className="wrap-anywhere not-empty:mt-2">
      {message}
    </StatusText>
  );
}

type DraftNotesProps = { humaniseNote: string; variantNote: string };

export function DraftNotes({ humaniseNote, variantNote }: DraftNotesProps) {
  return (
    <>
      <Alert mode="live" role="status" tone="warning" size="xs" className="not-empty:mt-3">
        {humaniseNote}
      </Alert>
      <Alert mode="live" role="status" tone="neutral" size="xs" className="not-empty:mt-3">
        {variantNote}
      </Alert>
    </>
  );
}
