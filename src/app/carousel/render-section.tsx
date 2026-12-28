"use client";

import { useEffect, useRef, type ReactNode, type Ref } from "react";
import { Alert, Badge, Button, Card, EmptyState, Field, Icon, Select, Skeleton, Spinner, StatusText, cls, cx } from "@/components/ui";
import type { Channel } from "@/lib/schemas/enums";
import { deckRef, folderOf, plural, str, type RenderGate } from "./options";
import { GateNote } from "./gate-note";
import { ErrorWithRetry, Panel } from "./section";
import { useCopy } from "./use-copy";
import type { DeckOutputState, ExportFormat, ExportSummary } from "./use-deck-output";

type Props = {
  headingRef: Ref<HTMLHeadingElement>;
  output: DeckOutputState;
  loaded: boolean;
  isBusy: boolean;
  busy: string;
  date: string;
  channel: Channel;
  slideCount: number;
  gate: RenderGate;
  error: ReactNode;
  onTurnOn: () => void;
  onSave: () => void;
  onRender: () => void;
  onExport: () => void;
};

function useFocusOnChange<T>(value: T, ready: boolean) {
  const target = useRef<HTMLHeadingElement>(null);
  const seen = useRef(value);
  useEffect(() => {
    if (seen.current !== value && ready) target.current?.focus();
    seen.current = value;
  }, [value, ready]);
  return target;
}

function RenderResult({ files, rendering, expected }: { files: string[]; rendering: boolean; expected: number }) {
  const heading = useFocusOnChange(files, files.length > 0);
  const { copy, failed } = useCopy();

  if (rendering) {
    return (
      <div role="status" aria-label="Rendering the slide images" className="grid grid-cols-1 gap-3 border-t border-border pt-6">
        <p className="flex items-center gap-2 text-sm text-muted">
          <Spinner />
          Rendering the slide images. This can take a minute.
        </p>
        <Skeleton className="h-15 w-full max-w-prose @md:h-10" />
        <div className="grid gap-2 rounded-lg border border-border p-4">
          {Array.from({ length: expected }, (_, i) => (
            <Skeleton key={i} className="h-8 w-full max-w-md @md:h-4" />
          ))}
        </div>
        <Skeleton className="h-20 w-full max-w-md @md:h-8" />
      </div>
    );
  }

  if (files.length === 0) {
    return (
      <EmptyState icon="images" title="No images yet">
        Render the deck to get one PNG per slide and a PDF. The files are saved on this computer.
      </EmptyState>
    );
  }

  const folder = folderOf(files);
  return (
    <section aria-labelledby="render-files" className="grid grid-cols-1 gap-3 border-t border-border pt-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="render-files" ref={heading} tabIndex={-1} className="w-fit text-base font-semibold text-foreground">
          Rendered files
        </h3>
        <Badge tone="success" icon="circle-check">
          {plural(files.length, "file", "files")} saved
        </Badge>
      </div>
      <p className="max-w-prose text-sm text-muted">The images are on this computer. The browser cannot open them from here, so open the folder in File Explorer.</p>
      <ul aria-label="Rendered file paths" className={cx(cls.well, "grid gap-2 p-4")}>
        {files.map((f) => (
          <li key={f} className="flex items-start gap-2">
            <Icon name={f.endsWith(".pdf") ? "file-text" : "image"} size={16} className="mt-px text-subtle" />
            <span className={cx(cls.path, "min-w-0 break-all")}>content/{f}</span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button type="button" variant="secondary" size="sm" icon="copy" onClick={() => copy(folder, "Copied the folder path.")}>
          Copy folder path
        </Button>
        <p className="text-meta text-subtle">Next, open that folder, or export everything below as one ZIP.</p>
      </div>
      <StatusText>{failed ? "Could not copy. Select the path above and copy it by hand." : ""}</StatusText>
    </section>
  );
}

function ExportSummaryBox({ exported }: { exported: ExportSummary }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, [exported]);
  const deckPath = str(exported.deckPath);
  const pdf = str(exported.pdf);
  const altPath = str(exported.altPath);
  const altText = str(exported.altText);
  const pair = "grid grid-cols-1 gap-x-4 gap-y-0.5 @sm:grid-cols-[6rem_minmax(0,1fr)] @sm:items-baseline";
  const term = "text-subtle";
  const path = cx(cls.path, "break-all");
  return (
    <section aria-labelledby="export-summary" className="grid grid-cols-1 gap-3 border-t border-border pt-4">
      <h4 id="export-summary" ref={heading} tabIndex={-1} className="w-fit text-sm font-semibold text-foreground">
        Deck export summary
      </h4>
      <dl className="grid grid-cols-1 gap-2 text-sm">
        {deckPath && (
          <div className={pair}>
            <dt className={term}>Deck JSON</dt>
            <dd className={path}>content/{deckPath}</dd>
          </div>
        )}
        <div className={pair}>
          <dt className={term}>PNG slides</dt>
          <dd className="text-foreground tabular-nums">{Array.isArray(exported.pngs) ? exported.pngs.length : 0}</dd>
        </div>
        <div className={pair}>
          <dt className={term}>PDF</dt>
          <dd className={pdf ? path : "text-foreground"}>{pdf ? `content/${pdf}` : "None"}</dd>
        </div>
        <div className={pair}>
          <dt className={term}>Alt text file</dt>
          <dd className={altPath ? path : "text-foreground"}>{altPath ? `content/${altPath}` : "Generated from slides"}</dd>
        </div>
      </dl>
      {altText && (
        <div>
          <p className="text-overline text-subtle uppercase">Alt text</p>
          <p className="mt-1.5 max-w-[68ch] text-sm whitespace-pre-wrap text-foreground wrap-break-word">{altText}</p>
        </div>
      )}
    </section>
  );
}

export function RenderPanel({ headingRef, output, loaded, isBusy, busy, date, channel, slideCount, gate, error, onTurnOn, onSave, onRender, onExport }: Props) {
  const rendering = busy === "render";
  const exporting = busy === "export";
  return (
    <>
      <Panel id="stage-render" title="Render the images" description={`Uses the deck saved for ${deckRef(date, channel)}.`} headingRef={headingRef}>
        <GateNote gate={gate} makes="slide images" disabled={isBusy || !loaded} onTurnOn={onTurnOn} onSave={onSave} />
        <div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button type="button" variant="primary" icon="images" loading={rendering} disabled={isBusy || !loaded} onClick={onRender}>
              {rendering ? "Rendering…" : "Render images"}
            </Button>
            <p className="text-meta text-subtle">One PNG per slide, plus a PDF of the deck.</p>
          </div>
          <Alert mode="live" role="status" tone="warning" className="not-empty:mt-3">
            {output.skipped && "Rendering is off, so no images were made. Turn it on, then render again."}
          </Alert>
          {error}
        </div>
        <RenderResult files={output.files} rendering={rendering} expected={slideCount > 0 ? slideCount + 1 : 4} />
      </Panel>

      <Card as="section" aria-labelledby="export-title" className="@container grid grid-cols-1 gap-4" pad="p-4 sm:p-6">
        <div>
          <h3 id="export-title" className="text-base font-semibold text-foreground">
            Export the deck
          </h3>
          <p className="mt-0.5 text-meta text-subtle">Download the deck, its images and alt text as one ZIP, or list what an export holds.</p>
        </div>
        <div>
          <div className="flex flex-wrap items-end gap-3">
            <Field id="export-format" label="Export format" className="min-w-0 flex-1 basis-56">
              <Select append="w-full" value={output.exportFormat} disabled={isBusy} onChange={(e) => output.setExportFormat(e.target.value as ExportFormat)}>
                <option value="zip">ZIP (PNGs + PDF + alt.txt)</option>
                <option value="json">JSON metadata</option>
              </Select>
            </Field>
            <Button type="button" variant="secondary" icon="download" loading={exporting} disabled={isBusy || date === ""} onClick={onExport}>
              {exporting ? "Exporting…" : "Export deck"}
            </Button>
          </div>
          <StatusText className="not-empty:mt-2" size="xs">
            {date === "" ? "Pick a date in the Slides stage to export a deck." : ""}
          </StatusText>
          <Alert mode="live" className="not-empty:mt-3">
            {output.exportError && <ErrorWithRetry message={output.exportError} label="Retry export" disabled={isBusy} onRetry={onExport} />}
          </Alert>
        </div>
        {output.exported && <ExportSummaryBox exported={output.exported} />}
      </Card>
    </>
  );
}
