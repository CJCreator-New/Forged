import { Alert, cls } from "@/components/ui";
import type { UnreadableFile } from "@/lib/schemas/post";

export function UnreadableNotice({ files, className }: { files: readonly UnreadableFile[] | undefined; className?: string }) {
  if (!files || files.length === 0) return null;
  return (
    <Alert mode="bare" role="note" tone="warning" className={className}>
      {files.length === 1 ? "1 file has an error. Fix it" : `${files.length} files have errors. Fix them`} by hand in a text editor, then load the week again. The app does not change broken files.
      {files.map((f) => (
        <span key={f.path} className="mt-1 block">
          <span className={cls.path}>content/{f.path}</span>: {f.error}
        </span>
      ))}
    </Alert>
  );
}
