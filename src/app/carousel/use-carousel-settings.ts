"use client";

import { useCallback, useState } from "react";
import { apiJson, errorText } from "@/lib/client/api";
import { useAction } from "@/lib/client/use-action";
import { DEFAULT_SETTINGS, settingsFromRows, type CarouselSettings, type FeatureRow } from "./options";

export type FlowKey = "save" | "deck" | "render" | "export" | "logo";
export type FlowAction = Pick<ReturnType<typeof useAction<FlowKey>>, "run" | "setError">;

export const errText = (d: unknown) => errorText(d, "Something went wrong.");

export async function loadFeatureRows(initialRows?: readonly FeatureRow[]): Promise<readonly FeatureRow[] | null> {
  if (initialRows) return initialRows;
  const f = await apiJson("GET /api/features");
  return f.ok && Array.isArray(f.data) ? f.data : null;
}

export function useCarouselSettings({ run, setError }: FlowAction, initialRows?: readonly FeatureRow[]) {
  const [settings, setSettings] = useState<CarouselSettings>(() => (initialRows ? settingsFromRows(initialRows) : DEFAULT_SETTINGS));
  const [saveMsg, setSaveMsg] = useState("");

  const update = useCallback(<K extends keyof CarouselSettings>(key: K, value: CarouselSettings[K]) => {
    setSettings((s) => ({ ...s, [key]: value }));
  }, []);

  const loadFeatures = async () => {
    const rows = await loadFeatureRows(initialRows);
    if (rows) setSettings(settingsFromRows(rows));
  };

  const save = () =>
    run("save", async () => {
      setSaveMsg("");
      const { render, icons, logoOn, theme, corner, card, padding } = settings;
      const body = { carousel_render: render, icons, logo: { enabled: logoOn }, theme, styling: { corner, card, padding } };
      const r = await apiJson("PATCH /api/features", { body });
      if (!r.ok) setError(errText(r.data));
      else setSaveMsg("Saved. If a switch looks unchanged on the next step, reload the page.");
    });

  return { settings, update, saveMsg, loadFeatures, save };
}
