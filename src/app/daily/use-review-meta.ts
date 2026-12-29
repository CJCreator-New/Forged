"use client";

import { useState } from "react";
import { apiJson } from "@/lib/client/api";
import { reasonsOrError } from "@/lib/client/parsers";
import { errMsg, exportedPath } from "./result-card-model";
import type { CardCore } from "./use-card-core";
import type { DraftResult } from "./helpers";

export function useReviewMeta(r: DraftResult, date: string, core: CardCore) {
  const [reviewRequired, setReviewRequired] = useState(Boolean(r.review_required));
  const [reviewed, setReviewed] = useState(r.status === "reviewed");
  const [exported, setExported] = useState(r.status === "exported");
  const [exportPath, setExportPath] = useState<string | null>(null);
  const [editRating, setEditRating] = useState<number | null>(typeof r.edit_rating === "number" ? r.edit_rating : null);
  const { name, run, act, patchPick, setError, done } = core;

  function clearExport() {
    setExported(false);
    setExportPath(null);
  }

  function resetReview() {
    setReviewed(false);
    clearExport();
  }

  async function changeReviewRequired(nextRequired: boolean, relint: (required: boolean) => Promise<void>) {
    const prevRequired = reviewRequired;
    const prevReviewed = reviewed;
    await run("pick", async () => {
      const nextReviewed = nextRequired ? reviewed : false;
      const status = nextRequired && nextReviewed ? "reviewed" : "draft";
      setReviewRequired(nextRequired);
      setReviewed(nextReviewed);
      const { ok, data } = await apiJson("PATCH /api/pick", {
        body: { date, platform: r.platform, review_required: nextRequired, status },
      });
      if (!ok) {
        setReviewRequired(prevRequired);
        setReviewed(prevReviewed);
        return setError(errMsg(data));
      }
      clearExport();
      await relint(nextRequired);
      done(nextRequired ? "Marked as needing review." : "Review requirement cleared.");
    });
  }

  async function changeReviewed(nextReviewed: boolean) {
    const prevReviewed = reviewed;
    const body = { date, platform: r.platform, review_required: reviewRequired, status: nextReviewed ? "reviewed" : "draft" };
    const saved = await act("pick", "PATCH /api/pick", body, { before: () => setReviewed(nextReviewed) });
    if (!saved) return setReviewed(prevReviewed);
    clearExport();
    done(nextReviewed ? "Marked as reviewed." : "Marked as draft.");
  }

  async function changeEditRating(nextRating: number) {
    if (!(await patchPick({ edit_rating: nextRating }))) return;
    setEditRating(nextRating);
    done(`Saved edit rating (${nextRating} of 5).`);
  }

  async function exportPost(saveEdits: () => Promise<boolean>, overrideHealthClaims: boolean) {
    if (!(await saveEdits())) return;
    const err = (d: unknown) => reasonsOrError(d, "Could not export the post.");
    const data = await act("export", "POST /api/export/post", { date, channel: r.platform, ...(overrideHealthClaims ? { overrideHealthClaims } : {}) }, { err });
    if (!data) return;
    const pathStr = exportedPath(data.path);
    setExported(true);
    setExportPath(pathStr || null);
    done(pathStr ? `${name} post exported to ${pathStr}.` : `${name} post exported.`);
  }

  return { reviewRequired, reviewed, exported, exportPath, editRating, resetReview, changeReviewRequired, changeReviewed, changeEditRating, exportPost };
}
