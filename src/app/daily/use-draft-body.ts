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
  const { name, patchPick, applyLint, setError, done } = core;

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
      done(`${name} draft copied.`);
    } catch {
      setError("Could not copy the draft. Select the text and copy it by hand.");
    }
  }

  async function copyPath() {
    try {
      await navigator.clipboard.writeText(`content/${r.path}`);
      done(`${name} file path copied.`);
    } catch {
      setError("Could not copy the file path. Select it and copy it by hand.");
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
    done(`${name} edits saved. Review again before exporting.`);
    return true;
  }

  async function toggleEditing() {
    if (!editing) return setEditing(true);
    if (await saveEdits()) setEditing(false);
  }

  return { currentBody, setCurrentBody, dirty: currentBody !== savedBody, editing, copied, copy, copyPath, saveEdits, toggleEditing, replaceBody };
}

export type DraftBody = ReturnType<typeof useDraftBody>;
