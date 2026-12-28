"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export function useFocusLater(): (id: string) => void {
  const target = useRef<string | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = target.current;
    if (!id) return;
    target.current = null;
    document.getElementById(id)?.focus();
  }, [tick]);
  return useCallback((id: string) => {
    target.current = id;
    setTick((n) => n + 1);
  }, []);
}

export function revealInline(el: HTMLElement | null) {
  const list = el?.parentElement;
  if (!el || !list) return;
  const box = el.getBoundingClientRect();
  const frame = list.getBoundingClientRect();
  if (box.left < frame.left) list.scrollBy({ left: box.left - frame.left - 8 });
  else if (box.right > frame.right) list.scrollBy({ left: box.right - frame.right + 8 });
}
