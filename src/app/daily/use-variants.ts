"use client";

import { useState } from "react";
import { apiJson } from "@/lib/client/api";
import { useMountLoad } from "@/lib/client/use-action";
import { initialVariants, shouldLoadSavedVariants, str } from "./result-card-model";
import { mapSavedVariants, type DraftResult, type PostLength, type VariantItem } from "./helpers";
import type { CardCore } from "./use-card-core";
import type { DraftBody } from "./use-draft-body";

type Chosen = { index: number; body: string };

const chosenFrom = (list: VariantItem[], index: number | null | undefined): Chosen | null => {
  const found = list.find((v) => v.variant_index === index);
  return found ? { index: found.variant_index, body: found.body } : null;
};

type VariantsContext = { body: DraftBody; usedTopic: string; picked: string; activeLength: PostLength };

export function useVariants(r: DraftResult, date: string, core: CardCore, ctx: VariantsContext) {
  const initial = initialVariants(r);
  const [variants, setVariants] = useState<VariantItem[]>(initial.list);
  const [chosen, setChosen] = useState<Chosen | null>(chosenFrom(initial.list, initial.selected));
  const [savedOriginal, setSavedOriginal] = useState<string | null>(null);
  const [variantNote, setVariantNote] = useState(initial.note);
  const { name, act, patchPick, applyLint, done } = core;
  const { currentBody } = ctx.body;
  const selectedVariantIndex = chosen?.body === currentBody ? chosen.index : null;
  const originalBody = selectedVariantIndex === null ? currentBody : savedOriginal;

  useMountLoad(
    async (cancelled) => {
      if (!shouldLoadSavedVariants(initial.list.length, initial.count, date, r.path)) return;
      const { ok, data } = await apiJson("GET /api/pick", { query: { date, platform: r.platform } });
      if (!ok || cancelled() || !Array.isArray(data.variants) || data.variants.length === 0) return;
      const list = mapSavedVariants(data.variants);
      setVariants(list);
      setChosen(chosenFrom(list, data.variants.find((v) => v.selected)?.variant_index));
      setSavedOriginal(data.original);
      setVariantNote("");
    },
    [date, initial.count, initial.list.length, r.path, r.platform],
  );

  async function generate() {
    const { body, usedTopic, picked, activeLength } = ctx;
    if (!(await body.saveEdits())) return;
    const baseBody = body.currentBody;
    const req = { date, platform: r.platform, body: baseBody, topic: usedTopic, angle: picked, length: activeLength };
    const data = await act("variants", "POST /api/variants", req, { before: () => setVariantNote("") });
    if (!data) return;
    if (data.skipped === true) return setVariantNote(str(data.reason, "Variants are turned off (set to 1 in Settings)."));
    const list = Array.isArray(data.variants) ? data.variants : [];
    setVariants(list);
    setChosen(null);
    if (list.length === 0) setVariantNote("No variants were returned.");
  }

  async function select(v: VariantItem) {
    if (!(await ctx.body.saveEdits())) return;
    const req = { date, platform: r.platform, selected_variant_index: v.variant_index };
    const data = await act("select-variant", "PATCH /api/pick", req);
    if (!data) return;
    const body = str(data.body, v.body);
    setChosen({ index: v.variant_index, body });
    setSavedOriginal(data.original ?? null);
    ctx.body.replaceBody(body);
    applyLint(("lint" in data ? data.lint : undefined) ?? data.data?.lint ?? v.lint);
    done(`${name} draft switched to variant ${v.variant_index}.`);
  }

  async function revertToOriginal() {
    if (originalBody === null) return;
    const data = await patchPick({ body: originalBody });
    if (!data) return;
    setChosen(null);
    ctx.body.replaceBody(originalBody);
    applyLint(data.data?.lint);
    done(`${name} draft reverted to the original text.`);
  }

  return { variants, selectedVariantIndex, originalBody, variantNote, generate, select, revertToOriginal };
}
