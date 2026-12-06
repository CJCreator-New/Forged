"use client";
import { useEffect, useState } from "react";
import type { SwitchRow } from "../features/switches";
import { apiJson, type ApiResult } from "./api";

export interface StudioStatus {
  loaded: boolean;
  voiceReady: boolean | null;
  weeks: unknown[] | null;
  features: SwitchRow[] | null;
}

export type StudioOrder = "nav" | "page";

const voice = () => apiJson("GET /api/voice");
const week = () => apiJson("GET /api/week");
const features = () => apiJson("GET /api/features");

const START: Record<StudioOrder, () => [ReturnType<typeof voice>, ReturnType<typeof week>, ReturnType<typeof features>]> = {
  nav: () => {
    const v = voice();
    const f = features();
    return [v, week(), f];
  },
  page: () => [voice(), week(), features()],
};

const dataOf = <T,>(r: ApiResult<T>) => (r.ok ? r.data : undefined);

export async function loadStudioStatus(order: StudioOrder): Promise<Omit<StudioStatus, "loaded">> {
  const [voiceRes, weekRes, featuresRes] = START[order]();
  const [v, w, f] = await Promise.all([voiceRes.then(dataOf), weekRes.then(dataOf), featuresRes.then(dataOf)]);

  return {
    voiceReady: v === undefined ? null : v.exists === true,
    weeks: w && "weeks" in w && Array.isArray(w.weeks) ? w.weeks : null,
    features: Array.isArray(f) ? f : null,
  };
}

export function featureValue(rows: SwitchRow[] | null, key: string): unknown {
  return rows?.find((r) => r.key === key)?.currentValue;
}

const EMPTY: StudioStatus = { loaded: false, voiceReady: null, weeks: null, features: null };

export function useStudioStatus(order: StudioOrder, opts: { enabled?: boolean; reloadKey?: unknown } = {}): StudioStatus {
  const { enabled = true, reloadKey } = opts;
  const [status, setStatus] = useState<StudioStatus>(EMPTY);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void loadStudioStatus(order)
      .then((s) => {
        if (!cancelled) setStatus({ loaded: true, ...s });
      })
      .catch(() => {
        if (!cancelled) setStatus((prev) => ({ ...prev, loaded: true }));
      });
    return () => {
      cancelled = true;
    };
  }, [order, enabled, reloadKey]);
  return status;
}
