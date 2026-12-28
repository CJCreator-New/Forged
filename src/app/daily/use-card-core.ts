"use client";

import { useRef, useState } from "react";
import { useToast, type ToastInput } from "@/components/ui";
import { apiJson, type ApiError, type ApiKey, type BodyOf } from "@/lib/client/api";
import { useAction } from "@/lib/client/use-action";
import { parseLint, platformLabel, type LintState } from "@/lib/client/parsers";
import { errMsg, type Area, type Busy } from "./result-card-model";
import type { DraftResult, PostLength } from "./helpers";

export type PickFields = Omit<BodyOf<"PATCH /api/pick">, "date" | "platform">;
type ActOptions = { before?: () => void; err?: (d: ApiError) => string };

export function useCardCore(r: DraftResult, date: string) {
  const name = platformLabel(r.platform);
  const [lint, setLint] = useState<LintState>({ hard: r.hard, soft: r.soft, passed: r.passed });
  const { busy, error, status, setError, setStatus, run } = useAction<Busy>();
  const [area, setArea] = useState<Area>("draft");
  const areaRef = useRef<Area>("draft");
  const toast = useToast();

  function begin(next: Area) {
    areaRef.current = next;
    setArea(next);
  }

  function done(message: string, action?: ToastInput["action"]) {
    if (areaRef.current === "checks" || areaRef.current === "review") setStatus(message);
    else toast({ message, action });
  }

  const applyLint = (value: unknown) => {
    const next = parseLint(value);
    if (next) setLint(next);
  };

  async function runLint(body: string, reviewRequired: boolean, length: PostLength) {
    const res = await apiJson("POST /api/lint", { body: { platform: r.platform, body, length, reviewRequired } });
    if (res.ok) applyLint(res.data);
    else setError(errMsg(res.data));
  }

  async function act<K extends ApiKey>(key: Busy, endpoint: K, body: BodyOf<K>, opts: ActOptions = {}) {
    const res = await run(key, () => {
      opts.before?.();
      return apiJson(endpoint, { body });
    });
    if (res && !res.ok) setError((opts.err ?? errMsg)(res.data));
    return res?.ok ? res.data : undefined;
  }

  const patchPick = (fields: PickFields) => act("pick", "PATCH /api/pick", { date, platform: r.platform, ...fields });

  return { name, busy, isBusy: busy !== "", error, status, area, setError, run, lint, applyLint, runLint, act, patchPick, begin, done };
}

export type CardCore = ReturnType<typeof useCardCore>;
