"use client";

import { useState } from "react";
import { apiJson } from "@/lib/client/api";
import { useAction } from "@/lib/client/use-action";
import { errText } from "./use-carousel-settings";

export function useIconSearch() {
  const [q, setQ] = useState("");
  const [names, setNames] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [failure, setFailure] = useState("");
  const { busy, run } = useAction<"icons">();

  const find = () =>
    run("icons", async () => {
      setNote("");
      setFailure("");
      const r = await apiJson("GET /api/icons", { query: { q } });
      if (!r.ok) return setFailure(errText(r.data));
      const list = r.data.names ?? [];
      setNames(list);
      if (list.length === 0) setNote("No icons match that search.");
    });

  function search(e: React.FormEvent) {
    e.preventDefault();
    void find();
  }

  return { q, setQ, names, note, failure, busy: busy !== "", find, search };
}

export type IconSearchState = ReturnType<typeof useIconSearch>;
