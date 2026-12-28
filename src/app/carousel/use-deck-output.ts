"use client";

import { useCallback, useState } from "react";
import { useToast } from "@/components/ui";
import { apiJson, apiRaw, downloadBlob, type ResponseOf } from "@/lib/client/api";
import type { Channel } from "@/lib/schemas/enums";
import { plural } from "./options";
import { errText, type FlowAction } from "./use-carousel-settings";

export type ExportFormat = "zip" | "json";
export type ExportSummary = Partial<ResponseOf<"POST /api/export/deck">>;

export function useDeckOutput({ run, setError }: FlowAction) {
  const [files, setFiles] = useState<string[]>([]);
  const [skipped, setSkipped] = useState(false);
  const [exportFormat, setExportFormat] = useState<ExportFormat>("zip");
  const [exportError, setExportError] = useState("");
  const [exported, setExported] = useState<ExportSummary | null>(null);
  const toast = useToast();

  const reset = useCallback(() => {
    setFiles([]);
    setSkipped(false);
  }, []);

  const renderImages = (date: string, channel: Channel) =>
    run("render", async () => {
      reset();
      const r = await apiJson("POST /api/render", { body: { date, channel } });
      if (!r.ok) return setError(errText(r.data));
      if (r.data.skipped === true) return setSkipped(true);
      const list = r.data.files ?? [];
      setFiles(list);
      toast({ message: `Rendered ${plural(list.length, "file", "files")}.` });
    });

  async function exportDeckFiles(date: string, channel: Channel) {
    if (!date) return;
    await run("export", async () => {
      setExportError("");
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
        return toast({ message: `Downloaded ${name}.` });
      }
      setExported((await r.res.json().catch(() => ({}))) as ExportSummary);
      toast({ message: "Exported deck metadata (JSON)." });
    });
  }

  return { files, skipped, exportFormat, setExportFormat, exportError, exported, reset, renderImages, exportDeckFiles };
}

export type DeckOutputState = ReturnType<typeof useDeckOutput>;
