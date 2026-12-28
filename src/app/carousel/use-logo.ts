"use client";

import { useState } from "react";
import { useToast } from "@/components/ui";
import { apiJson, type ResponseOf } from "@/lib/client/api";
import { str } from "./options";
import { errText, type FlowAction } from "./use-carousel-settings";

export type LogoInfo = Pick<ResponseOf<"GET /api/logo">, "present" | "kind">;

export function useLogo({ run }: FlowAction) {
  const [logo, setLogo] = useState<LogoInfo>({ present: false, kind: null });
  const [logoError, setLogoError] = useState("");
  const toast = useToast();

  async function loadLogo() {
    const l = await apiJson("GET /api/logo");
    if (l.ok) setLogo({ present: l.data.present === true, kind: l.data.kind ?? null });
  }

  async function uploadLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const form = new FormData();
    form.append("file", file);
    const r = await run(
      "logo",
      async () => {
        setLogoError("");
        const res = await apiJson("POST /api/logo", { body: form });
        if (!res.ok) setLogoError(errText(res.data));
        return res;
      },
      { clear: false },
    );
    if (!r?.ok) return;
    toast({ message: str(r.data.message) ?? "Logo saved." });
    await loadLogo();
  }

  return { logo, logoError, loadLogo, uploadLogo };
}

export type LogoState = ReturnType<typeof useLogo>;
