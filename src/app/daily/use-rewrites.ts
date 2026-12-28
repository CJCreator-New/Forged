"use client";

import { useState } from "react";
import { apiJson } from "@/lib/client/api";
import { errMsg, str, type BodyDiff } from "./result-card-model";
import type { CardCore } from "./use-card-core";
import type { DraftBody } from "./use-draft-body";
import type { DraftResult, PostLength } from "./helpers";

type LengthContext = { body: DraftBody; reviewRequired: boolean; usedTopic: string; picked: string };

export function useLengthRegen(r: DraftResult, date: string, defaultLength: PostLength, core: CardCore, ctx: LengthContext) {
  const [activeLength, setActiveLength] = useState<PostLength>(r.length ?? defaultLength);
  const [selectedLength, setSelectedLength] = useState<PostLength>(r.length ?? defaultLength);
  const [lengthNote, setLengthNote] = useState("");
  const { name, act, applyLint, runLint, done } = core;

  async function regenerate() {
    const { body, reviewRequired, usedTopic, picked } = ctx;
    if (!(await body.saveEdits())) return;
    const req = { date, platform: r.platform, length: selectedLength, topic: usedTopic, angle: picked };
    const data = await act("length", "POST /api/length", req, { before: () => setLengthNote("") });
    if (!data) return;
    const nextLength = data.length ?? selectedLength;
    const nextBody = str(data.body, body.currentBody);
    setActiveLength(nextLength);
    body.replaceBody(nextBody);
    if (data.lint) applyLint(data.lint);
    else await runLint(nextBody, reviewRequired, nextLength);
    if (typeof data.previousPath === "string" && data.previousPath !== "") {
      setLengthNote(`Previous version kept at content/${data.previousPath}.`);
    }
    done(`${name} draft regenerated at ${nextLength} length.`);
  }

  return { activeLength, selectedLength, setSelectedLength, lengthNote, regenerate };
}

type HumaniseContext = { body: DraftBody; reviewRequired: boolean; activeLength: PostLength };

export function useHumanise(r: DraftResult, date: string, core: CardCore, ctx: HumaniseContext) {
  const [diff, setDiff] = useState<BodyDiff | null>(r.rawBody ? { before: r.rawBody, after: r.body, changes: [] } : null);
  const [humaniseNote, setHumaniseNote] = useState("");
  const [showDiff, setShowDiff] = useState(false);
  const { name, run, applyLint, runLint, setError, done } = core;

  async function humanise() {
    const { body, reviewRequired, activeLength } = ctx;
    if (!(await body.saveEdits())) return;
    const previousText = body.currentBody;
    await run("humanise", async () => {
      setHumaniseNote("");
      const { ok, data } = await apiJson("POST /api/humanise", { body: { text: previousText, date, platform: r.platform } });
      if (!ok) return setError(errMsg(data));
      if (data.skipped === true) return setHumaniseNote(str(data.reason, "Humanise pass is turned off in Settings."));
      if (data.keptNumbers === false) {
        return setHumaniseNote("Humanise rewrite changed a number in the post, so the original draft was kept.");
      }
      const rewrite = str(data.rewrite, "");
      if (!rewrite) return setHumaniseNote("No rewrite was returned.");
      const changes = Array.isArray(data.changes) ? data.changes : [];
      setDiff({ before: previousText, after: rewrite, changes });
      body.replaceBody(rewrite);
      if (data.lint) applyLint(data.lint);
      else await runLint(rewrite, reviewRequired, activeLength);
      done(`${name} draft humanised.`, { label: "See changes", run: () => setShowDiff(true) });
    });
  }

  const openDiff = () => setShowDiff(true);
  const closeDiff = () => setShowDiff(false);

  return { diff, humaniseNote, showDiff, humanise, openDiff, closeDiff };
}
