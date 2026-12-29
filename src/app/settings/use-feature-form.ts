"use client";

import { useState, type FormEvent } from "react";
import { useToast } from "@/components/ui";
import type { SwitchRow } from "@/lib/features/switches";
import { apiJson, errorText, NETWORK_ERROR } from "@/lib/client/api";
import { useAction } from "@/lib/client/use-action";
import { DEFAULT_STATE, changedFeatures, checkFeatures, extractFeatureState, type FeatureState, type FieldErrors, type FieldName } from "./features";

export const FEATURES_FILE = "config/features.local.json";
export const FEATURES_LOAD_ERROR = "Could not load feature switches.";

const FIELD_IDS: Record<FieldName, string> = { min_posts: "perf-min-posts", min_group: "perf-min-group", opacity: "logo-opacity" };

function focusField(name: FieldName) {
  const el = document.getElementById(FIELD_IDS[name]);
  el?.closest("details")?.setAttribute("open", "");
  el?.focus();
}

export function useFeatureForm(initialFeatures: SwitchRow[] | null) {
  const { busy, error, status, setError, setStatus, run } = useAction<"save" | "reset" | "reload">();
  const toast = useToast();
  const [initialDefaults] = useState(() => (initialFeatures ? extractFeatureState(initialFeatures, "defaultValue") : DEFAULT_STATE));
  const [initialCurrent] = useState(() => (initialFeatures ? extractFeatureState(initialFeatures, "currentValue") : DEFAULT_STATE));
  const [defaults, setDefaults] = useState<FeatureState>(initialDefaults);
  const [saved, setSaved] = useState<FeatureState>(initialCurrent);
  const [form, setForm] = useState<FeatureState>(initialCurrent);
  const [minPostsInput, setMinPosts] = useState(String(initialCurrent.performance_loop.min_posts));
  const [minGroupInput, setMinGroup] = useState(String(initialCurrent.performance_loop.min_group));
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [loadError, setLoadError] = useState(initialFeatures ? "" : FEATURES_LOAD_ERROR);

  const off = busy !== "";
  const changed = changedFeatures(form, saved, minPostsInput, minGroupInput);

  function clearField(name: FieldName) {
    setFieldErrors((errors) => (name in errors ? { ...errors, [name]: undefined } : errors));
  }

  function set(patch: Partial<FeatureState>) {
    setForm({ ...form, ...patch });
    if (status) setStatus("");
  }

  function setLogo(patch: Partial<FeatureState["logo"]>) {
    set({ logo: { ...form.logo, ...patch } });
    if ("opacity" in patch) clearField("opacity");
  }

  function setMinPostsInput(value: string) {
    setMinPosts(value);
    clearField("min_posts");
    if (status) setStatus("");
  }

  function setMinGroupInput(value: string) {
    setMinGroup(value);
    clearField("min_group");
    if (status) setStatus("");
  }

  function applySaved(cur: FeatureState) {
    setSaved(cur);
    setForm(cur);
    setMinPosts(String(cur.performance_loop.min_posts));
    setMinGroup(String(cur.performance_loop.min_group));
    setFieldErrors({});
  }

  function applyLoadedFeatures(rows: SwitchRow[]) {
    setDefaults(extractFeatureState(rows, "defaultValue"));
    applySaved(extractFeatureState(rows, "currentValue"));
    setLoadError("");
  }

  const persist = (key: "save" | "reset", payload: FeatureState, successMessage: string) =>
    run(key, async () => {
      const res = await apiJson("PATCH /api/features", { body: payload });
      if (!res.ok) {
        setError(errorText(res.data, "Could not save settings. Check that the app is running, then save again."));
        return false;
      }
      const refresh = await apiJson("GET /api/features");
      if (!refresh.status) {
        setError(NETWORK_ERROR);
        return false;
      }
      if (refresh.ok && Array.isArray(refresh.data)) applyLoadedFeatures(refresh.data);
      else applySaved(payload);
      setStatus(successMessage);
      return true;
    });

  async function save(e: FormEvent) {
    e.preventDefault();
    const check = checkFeatures(form, minPostsInput, minGroupInput);
    if (!check.ok) {
      setFieldErrors(check.errors);
      setError("");
      setStatus("");
      const first = (Object.keys(FIELD_IDS) as FieldName[]).find((name) => check.errors[name]);
      if (first) focusField(first);
      return;
    }
    setFieldErrors({});
    if (await persist("save", check.payload, `Saved settings to ${FEATURES_FILE}.`)) toast({ message: "Saved settings" });
  }

  async function reset() {
    const before = saved;
    if (!(await persist("reset", defaults, "Reset all features to their defaults."))) return;
    const undo = JSON.stringify(before) === JSON.stringify(defaults) ? undefined : { label: "Undo", run: () => void restore(before) };
    toast({ message: "Reset all features to their defaults", action: undo });
  }

  async function restore(previous: FeatureState) {
    if (await persist("save", previous, "Restored your previous settings.")) toast({ message: "Restored your previous settings" });
  }

  const reload = () =>
    run(
      "reload",
      async () => {
        const res = await apiJson("GET /api/features");
        if (!res.status) return setLoadError(NETWORK_ERROR);
        if (!res.ok || !Array.isArray(res.data)) return setLoadError(errorText(res.data, FEATURES_LOAD_ERROR));
        applyLoadedFeatures(res.data);
      },
      { clear: false },
    );

  return {
    busy,
    off,
    error,
    status,
    defaults,
    saved,
    form,
    changed,
    fieldErrors,
    loadError,
    minPostsInput,
    minGroupInput,
    set,
    setLogo,
    setMinPostsInput,
    setMinGroupInput,
    save,
    reset,
    reload,
  };
}

export type FeatureForm = ReturnType<typeof useFeatureForm>;
