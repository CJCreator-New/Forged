"use client";

import { useCallback, useState } from "react";
import { useToast } from "@/components/ui";
import { apiJson, errorText } from "@/lib/client/api";
import { useAction } from "@/lib/client/use-action";
import { initialSettings, renderGate, type CarouselSettings, type FeatureRow } from "./options";

export type FlowKey = "save" | "deck" | "render" | "export" | "logo";
export type FlowAction = Pick<ReturnType<typeof useAction<FlowKey>>, "run" | "setError">;

export const errText = (d: unknown) => errorText(d, "Something went wrong.");

export function useCarouselSettings({ run, setError }: FlowAction, initialRows: readonly FeatureRow[] | null) {
  const [initial] = useState(() => initialSettings(initialRows));
  const [settings, setSettings] = useState<CarouselSettings>(initial.settings);
  const [savedRender, setSavedRender] = useState(initial.settings.render);
  const toast = useToast();

  const update = useCallback(<K extends keyof CarouselSettings>(key: K, value: CarouselSettings[K]) => {
    setSettings((s) => ({ ...s, [key]: value }));
  }, []);

  const persist = (next: CarouselSettings, done: string) =>
    run("save", async () => {
      const { render, icons, logoOn, theme, corner, card, padding } = next;
      const body = { carousel_render: render, icons, logo: { enabled: logoOn }, theme, styling: { corner, card, padding } };
      const r = await apiJson("PATCH /api/features", { body });
      if (!r.ok) return setError(errText(r.data));
      setSavedRender(render);
      toast({ message: done });
    });

  const save = () => persist(settings, "Saved your defaults.");

  const turnOnRender = () => {
    const next = { ...settings, render: true };
    setSettings(next);
    return persist(next, "Rendering is on. Saved your defaults.");
  };

  return { settings, update, save, turnOnRender, gate: renderGate(settings.render, savedRender), loadError: initial.loadError };
}
