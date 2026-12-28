"use client";

import { useState } from "react";
import { apiJson, errorText, NETWORK_ERROR } from "@/lib/client/api";
import { useMountLoad } from "@/lib/client/use-action";
import { isRecord, parseSettings, type SettingsDetails } from "./features";

export type DetailsPhase = "loading" | "retrying" | "ready" | "error";

export const DETAILS_LOAD_ERROR = "Could not load settings details.";

export function useSettingsDetails() {
  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState<DetailsPhase>("loading");
  const [error, setError] = useState("");
  const [details, setDetails] = useState<SettingsDetails>(() => parseSettings({}));

  useMountLoad(
    async (isCancelled) => {
      const sets = await apiJson("GET /api/settings");
      if (isCancelled()) return;
      if (!sets.status || !sets.ok || !isRecord(sets.data)) {
        setError(sets.status ? errorText(sets.data, DETAILS_LOAD_ERROR) : NETWORK_ERROR);
        setPhase("error");
        return;
      }
      setDetails(parseSettings(sets.data));
      setError("");
      setPhase("ready");
    },
    [attempt],
  );

  function retry() {
    setPhase("retrying");
    setAttempt((n) => n + 1);
  }

  return { phase, error, details, retry };
}

export type DetailsState = ReturnType<typeof useSettingsDetails>;
