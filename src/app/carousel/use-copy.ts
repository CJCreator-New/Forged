"use client";

import { useState } from "react";
import { useToast } from "@/components/ui";

export function useCopy() {
  const toast = useToast();
  const [failed, setFailed] = useState(false);

  async function copy(text: string, done: string) {
    try {
      await navigator.clipboard.writeText(text);
      setFailed(false);
      toast({ message: done });
    } catch {
      setFailed(true);
    }
  }

  return { copy, failed };
}
