"use client";

import { useEffect, useRef, useState } from "react";
import type { CardCore } from "./use-card-core";
import type { DraftResult } from "./helpers";

export function useDraftBody(r: DraftResult, core: CardCore, onSaved: () => void) {
  const [currentBody, setCurrentBody] = useState(r.body);
  const [savedBody, setSavedBody] = useState(r.body);
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const { patchPick, applyLint, setError, setStatus } = core;

  useEffect(() => () => clearTimeout(copiedTimer.current), []);

  function markSaved(body: string) {
    setSavedBody(body);
    onSaved();
  }

  function replaceBody(body: string) {
    setCurrentBody(body);
    markSaved(body);
  }

  async function copy() {
    if (!currentBody) return;
    try {
      await navigator.clipboard.writeText(currentBody);
      setCopied(true);
      clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy to clipboard.");
    }
  }

  async function saveEdits(): Promise<boolean> {
    if (r.path === "" || currentBody === savedBody) return true;
    if (currentBody.trim() === "") {
      setError("The post text is empty. Add text before saving.");
      return false;
    }
    const data = await patchPick({ body: currentBody });
    if (!data) return false;
    markSaved(currentBody);
    applyLint(data.data?.lint);
    setStatus("Saved your edits. Review again before exporting.");
    return true;
  }

  async function toggleEditing() {
    if (!editing) return setEditing(true);
    if (await saveEdits()) setEditing(false);
  }

  return { currentBody, setCurrentBody, editing, copied, copy, saveEdits, toggleEditing, replaceBody };
}

export type DraftBody = ReturnType<typeof useDraftBody>;
