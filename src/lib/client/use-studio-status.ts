"use client";
// Studio overview data shared by the nav rail and the home page: voice profile, saved weeks, feature rows.
import { useEffect, useState } from "react";

export type FeatureRow = { key?: string; currentValue?: unknown };

export interface StudioStatus {
  loaded: boolean;
  /** null when /api/voice failed or was unreachable. */
  voiceReady: boolean | null;
  /** null when /api/week failed or did not return a list. Raw entries, newest first (nav uses [0], home uses length). */
  weeks: unknown[] | null;
  /** null when /api/features failed or did not return a list. */
  features: FeatureRow[] | null;
}

/**
 * Request order differs between callers and the e2e mocks record it, so it is kept:
 * nav: voice, features, week. Home page: voice, week, features. All three run in parallel either way.
 */
export type StudioOrder = "nav" | "page";
const ORDER: Record<StudioOrder, readonly ("voice" | "week" | "features")[]> = {
  nav: ["voice", "features", "week"],
  page: ["voice", "week", "features"],
};

async function readJson(res: Response | null, empty: unknown): Promise<unknown> {
  if (!res?.ok) return undefined;
  return res.json().catch(() => empty);
}

/** Pure loader, exported for tests. Never throws. */
export async function loadStudioStatus(order: StudioOrder): Promise<Omit<StudioStatus, "loaded">> {
  const names = ORDER[order];
  const responses = await Promise.all(names.map((n) => fetch(`/api/${n}`).catch(() => null)));
  const by = Object.fromEntries(names.map((n, i) => [n, responses[i]])) as Record<(typeof names)[number], Response | null>;

  const v = (await readJson(by.voice, {})) as { exists?: boolean } | undefined;
  const w = (await readJson(by.week, {})) as { weeks?: unknown } | undefined;
  const f = await readJson(by.features, []);

  return {
    voiceReady: v === undefined ? null : v.exists === true,
    weeks: w && Array.isArray(w.weeks) ? w.weeks : null,
    features: Array.isArray(f) ? (f as FeatureRow[]) : null,
  };
}

export function featureValue(rows: FeatureRow[] | null, key: string): unknown {
  return rows?.find((r) => r.key === key)?.currentValue;
}

const EMPTY: StudioStatus = { loaded: false, voiceReady: null, weeks: null, features: null };

/** Loads once per `reloadKey` change; `enabled: false` skips loading (the nav hides on /prototype). */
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
