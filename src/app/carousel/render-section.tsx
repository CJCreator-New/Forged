import { Alert, Button, Field, Select, StatusText } from "@/components/ui";
import { str } from "./options";
import { Section } from "./section";
import type { DeckOutputState, ExportFormat, ExportSummary } from "./use-deck-output";

type Props = { output: DeckOutputState; loaded: boolean; isBusy: boolean; busy: string; hasDate: boolean; onRender: () => void; onExport: () => void };

function ExportSummaryBox({ exported }: { exported: ExportSummary }) {
  return (
    <div className="mt-3 rounded-lg border border-border bg-background p-3 text-sm">
      <p className="font-medium text-foreground">Deck export summary</p>
      <ul className="mt-1 list-disc pl-5 text-muted">
        {str(exported.deckPath) && <li>Deck JSON: content/{str(exported.deckPath)}</li>}
        <li>PNG slides: {Array.isArray(exported.pngs) ? exported.pngs.length : 0}</li>
        <li>PDF: {str(exported.pdf) ? `content/${str(exported.pdf)}` : "None"}</li>
        <li>Alt text file: {str(exported.altPath) ? `content/${str(exported.altPath)}` : "Generated from slides"}</li>
      </ul>
      {str(exported.altText) && (
        <pre className="mt-2 whitespace-pre-wrap break-words rounded-md border border-border bg-surface p-2.5 text-xs text-foreground">
          {str(exported.altText)}
        </pre>
      )}
    </div>
  );
}

export function RenderSection({ output, loaded, isBusy, busy, hasDate, onRender, onExport }: Props) {
  const { files, exported, exportNote } = output;
  return (
    <Section id="rd" title="3. Render images">
      <p className="mt-1 text-sm text-muted">Uses the saved deck for the date and channel above.</p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button type="button" variant="primary-offset" onClick={onRender} disabled={isBusy || !loaded}>
          {busy === "render" ? "Rendering..." : "Render images"}
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <Field id="export-format" label="Export format" look="sr-only">
            <Select look="offset-auto" id="export-format" value={output.exportFormat} onChange={(e) => output.setExportFormat(e.target.value as ExportFormat)} disabled={isBusy}>
              <option value="zip">ZIP (PNGs + PDF + alt.txt)</option>
              <option value="json">JSON metadata</option>
            </Select>
          </Field>
          <Button type="button" variant="secondary-38-offset" onClick={onExport} disabled={isBusy || !hasDate}>
            {busy === "export" ? "Exporting..." : "Export Deck"}
          </Button>
        </div>
      </div>
      <StatusText className="mt-3">{output.renderNote}</StatusText>
      <Alert mode="bare" className="mt-2" pad="px-3 py-2">
        {output.exportError}
      </Alert>
      {exportNote && (
        <StatusText className="mt-2" ink="success">
          {exportNote}
        </StatusText>
      )}
      {exported && <ExportSummaryBox exported={exported} />}
      {files.length > 0 && (
        <div className="mt-3 rounded-lg border border-success-border bg-success-bg p-3">
          <p className="text-sm text-muted">
            The images are saved on this computer, in the folder shown below. The browser cannot open them from
            here, so open that folder in File Explorer.
          </p>
          <ul className="mt-2 list-disc break-all pl-5 font-mono text-xs text-success-text">
            {files.map((f) => (
              <li key={f}>content/{f}</li>
            ))}
          </ul>
        </div>
      )}
    </Section>
  );
}
