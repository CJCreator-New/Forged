"use client";

import { useState } from "react";
import { apiJson } from "@/lib/client/api";
import { useAction } from "@/lib/client/use-action";
import { errText } from "./use-carousel-settings";

export function useIconSearch() {
  const [q, setQ] = useState("");
  const [names, setNames] = useState<string[]>([]);
  const [iconNote, setIconNote] = useState("");
  const { busy, run } = useAction<"icons">();

  async function search(e: React.FormEvent) {
    e.preventDefault();
    await run("icons", async () => {
      setIconNote("");
      const r = await apiJson("GET /api/icons", { query: { q } });
      if (!r.ok) return setIconNote(errText(r.data));
      const list = r.data.names ?? [];
      setNames(list);
      if (list.length === 0) setIconNote("No icons match that search.");
    });
  }

  return { q, setQ, names, iconNote, busy: busy !== "", search };
}

export type IconSearchState = ReturnType<typeof useIconSearch>;
