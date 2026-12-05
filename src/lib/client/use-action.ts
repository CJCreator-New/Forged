"use client";
import { useCallback, useEffect, useReducer, useRef } from "react";

export interface ActionState<K extends string> {
  busy: K | "";
  error: string;
  status: string;
}

export type ActionEvent<K extends string> =
  | { type: "start"; key: K; clear: boolean }
  | { type: "end" }
  | { type: "error"; value: string }
  | { type: "status"; value: string };

export function initialActionState<K extends string>(): ActionState<K> {
  return { busy: "", error: "", status: "" };
}

export function actionReducer<K extends string>(s: ActionState<K>, e: ActionEvent<K>): ActionState<K> {
  switch (e.type) {
    case "start":
      return { busy: e.key, error: e.clear ? "" : s.error, status: e.clear ? "" : s.status };
    case "end":
      return { ...s, busy: "" };
    case "error":
      return { ...s, error: e.value };
    case "status":
      return { ...s, status: e.value };
  }
}

export interface RunOptions {
  clear?: boolean;
  guard?: boolean;
}

export async function runAction<K extends string, T>(
  getBusy: () => K | "",
  dispatch: (e: ActionEvent<K>) => void,
  key: K,
  fn: () => Promise<T>,
  opts: RunOptions = {},
): Promise<T | undefined> {
  const { clear = true, guard = true } = opts;
  if (guard && getBusy() !== "") return undefined;
  dispatch({ type: "start", key, clear });
  try {
    return await fn();
  } catch {
    return undefined;
  } finally {
    dispatch({ type: "end" });
  }
}

export function useAction<K extends string>() {
  const [state, dispatch] = useReducer(actionReducer<K>, undefined, initialActionState<K>);
  const busyRef = useRef<K | "">("");
  const tracked = useCallback((e: ActionEvent<K>) => {
    if (e.type === "start") busyRef.current = e.key;
    if (e.type === "end") busyRef.current = "";
    dispatch(e);
  }, []);
  const setError = useCallback((value: string) => dispatch({ type: "error", value }), []);
  const setStatus = useCallback((value: string) => dispatch({ type: "status", value }), []);
  const run = useCallback(
    <T,>(key: K, fn: () => Promise<T>, opts?: RunOptions) => runAction(() => busyRef.current, tracked, key, fn, opts),
    [tracked],
  );
  return { ...state, setError, setStatus, run };
}

export function useMountLoad(fn: (isCancelled: () => boolean) => Promise<void>, deps: readonly unknown[]): void {
  useEffect(() => {
    let cancelled = false;
    void fn(() => cancelled).catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
