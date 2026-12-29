"use client";

import { useCallback, useRef, useState } from "react";
import { useToast } from "@/components/ui";
import { apiJson, downloadBlob, errorText, type BodyOf } from "@/lib/client/api";
import { reasonsOrError } from "@/lib/client/parsers";
import { actionReducer, initialActionState, runAction, type ActionEvent, type ActionState } from "@/lib/client/use-action";
import type { Channel } from "@/lib/schemas/enums";
import type { WeekDayPostEntry } from "@/lib/schemas/week";
import { CHANGED_NOTE } from "./helpers";

export type PostBusy = "patch" | "regen" | "export";
export type PostTarget = { week: string; date: string; channel: Channel };
export type PostPatch = Omit<BodyOf<"PATCH /api/week">, keyof PostTarget>;
export type PostRetry =
  | { kind: "patch"; patch: PostPatch; done: string }
  | { kind: "review"; next: boolean }
  | { kind: "regen"; feedback: string }
  | { kind: "export"; label: string };
export type PostActionView = ActionState<PostBusy> & { pendingReview: boolean | null; again: PostRetry | null };

type Deps = {
  onPostUpdated: (date: string, channel: Channel, updated: WeekDayPostEntry) => void;
  onRefreshWeek: () => Promise<void>;
  onRatingSaved: () => void;
};

const NET = "Could not reach the app.";
const SKIPPED = "Not regenerated: this post is already reviewed or exported, so it was kept as is.";
const CHANGED = "Not regenerated: this post changed while it was being rewritten, so your version was kept as it is.";
const IDLE = initialActionState<PostBusy>();

export const postKey = (t: PostTarget) => `${t.week}|${t.date}|${t.channel}`;

export function usePostActions({ onPostUpdated, onRefreshWeek, onRatingSaved }: Deps) {
  const toast = useToast();
  const [states, setStates] = useState<Record<string, ActionState<PostBusy>>>({});
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [retries, setRetries] = useState<Record<string, PostRetry | null>>({});
  const busyRef = useRef<Record<string, PostBusy | "">>({});

  const dispatchFor = useCallback((key: string, e: ActionEvent<PostBusy>) => {
    if (e.type === "start") busyRef.current[key] = e.key;
    if (e.type === "end") busyRef.current[key] = "";
    setStates((all) => ({ ...all, [key]: actionReducer(all[key] ?? IDLE, e) }));
  }, []);

  function run<T>(key: string, kind: PostBusy, fn: () => Promise<T>) {
    setRetries((all) => ({ ...all, [key]: null }));
    return runAction(
      () => busyRef.current[key] ?? "",
      (e: ActionEvent<PostBusy>) => dispatchFor(key, e),
      kind,
      fn,
    );
  }

  function fail(target: PostTarget, message: string, again: PostRetry | null = null) {
    const key = postKey(target);
    setRetries((all) => ({ ...all, [key]: again }));
    dispatchFor(key, { type: "error", value: message });
  }

  const note = (target: PostTarget, message: string) => dispatchFor(postKey(target), { type: "status", value: message });

  async function patchPost(target: PostTarget, cur: WeekDayPostEntry, patch: PostPatch, done: string, again?: PostRetry): Promise<"saved" | "ok" | false> {
    const r = await run(postKey(target), "patch", () => apiJson("PATCH /api/week", { body: { ...target, ...patch }, networkError: NET }));
    if (!r) return false;
    if (!r.ok) {
      fail(target, errorText(r.data, "Could not update post."), again ?? { kind: "patch", patch, done });
      return false;
    }
    const updated = "post" in r.data ? r.data.post : undefined;
    let saved = false;
    if (updated && updated.data && typeof updated.body === "string") {
      onPostUpdated(target.date, target.channel, { platform: target.channel, path: updated.path ?? cur.path, data: updated.data, body: updated.body });
      saved = true;
    }
    if ("edit_rating" in patch) onRatingSaved();
    note(target, done);
    return saved ? "saved" : "ok";
  }

  async function setReviewRequired(target: PostTarget, cur: WeekDayPostEntry, next: boolean) {
    const key = postKey(target);
    if (busyRef.current[key]) return;
    setPending((all) => ({ ...all, [key]: next }));
    const result = await patchPost(target, cur, { review_required: next }, next ? "Review required." : "Review optional.", { kind: "review", next });
    if (result === "ok") onPostUpdated(target.date, target.channel, { ...cur, data: { ...cur.data, review_required: next } });
    setPending((all) => {
      const rest = { ...all };
      delete rest[key];
      return rest;
    });
  }

  async function regenerate(target: PostTarget, feedback: string): Promise<"done" | "skipped" | false> {
    const note_ = feedback.trim();
    const body = { ...target, ...(note_ ? { feedback: note_ } : {}) };
    const r = await run(postKey(target), "regen", () => apiJson("POST /api/week/regenerate", { body, networkError: NET }));
    if (!r) return false;
    if (!r.ok) {
      fail(target, errorText(r.data, "Could not regenerate post."), { kind: "regen", feedback });
      return false;
    }
    if (r.data.result?.skipped === true) {
      const changed = r.data.result.notes.includes(CHANGED_NOTE);
      if (changed) await onRefreshWeek();
      note(target, changed ? CHANGED : SKIPPED);
      return "skipped";
    }
    await onRefreshWeek();
    note(target, "Post regenerated.");
    return "done";
  }

  async function exportPost(target: PostTarget, cur: WeekDayPostEntry, label: string) {
    const r = await run(postKey(target), "export", () => apiJson("POST /api/export/post", { body: { ...target, scope: "week" }, networkError: NET }));
    if (!r) return;
    if (!r.ok) return fail(target, reasonsOrError(r.data, "Export blocked."), { kind: "export", label });
    const data = r.data;
    if (typeof data.markdown === "string") {
      downloadBlob(new Blob([data.markdown], { type: "text/markdown;charset=utf-8" }), `${target.date}-${target.channel}.md`);
    }
    const nextData = data.data && typeof data.data === "object" ? data.data : { ...cur.data, status: "exported" as const };
    onPostUpdated(target.date, target.channel, { ...cur, data: nextData });
    toast({ message: `Exported ${label} as markdown.` });
  }

  async function copyPost(target: PostTarget, text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast({ message: `Copied ${label}.` });
    } catch {
      fail(target, "Could not copy to the clipboard. Select the text and copy it by hand.");
    }
  }

  function retry(target: PostTarget, cur: WeekDayPostEntry) {
    const again = retries[postKey(target)];
    if (!again) return;
    if (again.kind === "patch") void patchPost(target, cur, again.patch, again.done);
    else if (again.kind === "review") void setReviewRequired(target, cur, again.next);
    else if (again.kind === "regen") void regenerate(target, again.feedback);
    else void exportPost(target, cur, again.label);
  }

  function view(target: PostTarget): PostActionView {
    const key = postKey(target);
    return { ...(states[key] ?? IDLE), pendingReview: key in pending ? pending[key] : null, again: retries[key] ?? null };
  }

  return { view, patchPost, setReviewRequired, regenerate, exportPost, copyPost, retry };
}

export type PostActions = ReturnType<typeof usePostActions>;
