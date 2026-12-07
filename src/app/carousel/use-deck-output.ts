"use client";

import { useCallback, useState } from "react";
import { apiJson, apiRaw, downloadBlob, type ResponseOf } from "@/lib/client/api";
import type { Channel } from "@/lib/schemas/enums";
import { errText, type FlowAction } from "./use-carousel-settings";

export type ExportFormat = "zip" | "json";
export type ExportSummary = Partial<ResponseOf<"POST /api/export/deck">>;

export function useDeckOutput({ run, setError }: FlowAction) {
  const [files, setFiles] = useState<string[]>([]);
  const [renderNote, setRenderNote] = useState("");
  const [exportFormat, setExportFormat] = useState<ExportFormat>("zip");
  const [exportNote, setExportNote] = useState("");
  const [exportError, setExportError] = useState("");
  const [exported, setExported] = useState<ExportSummary | null>(null);

  const reset = useCallback(() => {
    setFiles([]);
    setRenderNote("");
  }, []);

  const renderImages = (date: string, channel: Channel) =>
    run("render", async () => {
      reset();
      const r = await apiJson("POST /api/render", { body: { date, channel } });
      if (!r.ok) return setError(errText(r.data));
      if (r.data.skipped === true) return setRenderNote("Rendering is off. Turn it on to make slide images.");
      setFiles(r.data.files ?? []);
    });

  async function exportDeckFiles(date: string, channel: Channel) {
    if (!date) return;
    await run("export", async () => {
      setExportError("");
      setExportNote("");
      setExported(null);
      const zip = exportFormat === "zip";
      const r = await apiRaw("/api/export/deck", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ date, channel, ...(zip ? { format: "zip" } : {}) }),
      });
      if (!r.ok || !r.res) return setExportError(errText(r.data));
      const name = `${date}-${channel}-deck.zip`;
      if (zip) {
        const blob = await r.res.blob().catch(() => null);
        if (!blob) return setExportError("Could not reach the app. Is it still running?");
        downloadBlob(blob, name, { revokeDelayMs: 1000 });
        return setExportNote(`Downloaded ${name}.`);
      }
      setExported((await r.res.json().catch(() => ({}))) as ExportSummary);
      setExportNote("Exported deck metadata (JSON).");
    });
  }

  return { files, renderNote, exportFormat, setExportFormat, exportNote, exportError, exported, reset, renderImages, exportDeckFiles };
}

export type DeckOutputState = ReturnType<typeof useDeckOutput>;
