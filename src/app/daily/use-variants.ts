"use client";

import { useState } from "react";
import { apiJson } from "@/lib/client/api";
import { useMountLoad } from "@/lib/client/use-action";
import { initialVariants, shouldLoadSavedVariants, str } from "./result-card-model";
import { mapSavedVariants, type DraftResult, type PostLength, type VariantItem } from "./helpers";
import type { CardCore } from "./use-card-core";
import type { DraftBody } from "./use-draft-body";

type VariantsContext = { body: DraftBody; usedTopic: string; picked: string; activeLength: PostLength };

export function useVariants(r: DraftResult, date: string, core: CardCore, ctx: VariantsContext) {
  const initial = initialVariants(r);
  const [variants, setVariants] = useState<VariantItem[]>(initial.list);
  const [selectedVariantIndex, setSelectedVariantIndex] = useState<number | null>(initial.selected);
  const [variantNote, setVariantNote] = useState(initial.note);
  const { name, act, applyLint, done } = core;

  useMountLoad(
    async (cancelled) => {
      if (!shouldLoadSavedVariants(initial.list.length, initial.count, date, r.path)) return;
      const { ok, data } = await apiJson("GET /api/pick", { query: { date, platform: r.platform } });
      if (!ok || cancelled() || !Array.isArray(data.variants) || data.variants.length === 0) return;
      setVariants(mapSavedVariants(data.variants));
      const sel = data.variants.find((v) => v.selected);
      if (sel) setSelectedVariantIndex(sel.variant_index);
      setVariantNote("");
    },
    [date, initial.count, initial.list.length, r.path, r.platform],
  );

  async function generate() {
    const { body, usedTopic, picked, activeLength } = ctx;
    const req = { date, platform: r.platform, body: body.currentBody, topic: usedTopic, angle: picked, length: activeLength };
    const data = await act("variants", "POST /api/variants", req, { before: () => setVariantNote("") });
    if (!data) return;
    if (data.skipped === true) return setVariantNote(str(data.reason, "Variants are turned off (set to 1 in Settings)."));
    const list = Array.isArray(data.variants) ? data.variants : [];
    setVariants(list);
    setSelectedVariantIndex(null);
    if (list.length === 0) setVariantNote("No variants were returned.");
  }

  async function select(v: VariantItem) {
    const req = { date, platform: r.platform, selected_variant_index: v.variant_index };
    const data = await act("select-variant", "PATCH /api/pick", req);
    if (!data) return;
    setSelectedVariantIndex(v.variant_index);
    ctx.body.replaceBody(str(data.body, v.body));
    applyLint(("lint" in data ? data.lint : undefined) ?? data.data?.lint ?? v.lint);
    done(`${name} draft switched to variant ${v.variant_index}.`);
  }

  return { variants, selectedVariantIndex, variantNote, generate, select };
}
