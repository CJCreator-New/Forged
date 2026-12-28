"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "./Icon";
import { cx, TONE, type Tone } from "./tokens";

export type ToastInput = {
  message: string;
  tone?: Tone;
  action?: { label: string; run: () => void };
  duration?: number;
};

type ToastItem = ToastInput & { id: number };

const ToastContext = createContext<(input: ToastInput) => void>(() => {});

export function useToast(): (input: ToastInput) => void {
  return useContext(ToastContext);
}

const ICONS: Record<Tone, IconName> = {
  neutral: "info",
  accent: "info",
  success: "circle-check",
  warning: "triangle-alert",
  danger: "circle-alert",
};

const MAX = 3;

function ToastRow({ item, onDone }: { item: ToastItem; onDone: (id: number) => void }) {
  const [held, setHeld] = useState(false);
  const tone = item.tone ?? "success";
  const duration = item.duration ?? (item.action ? 8000 : 4500);
  useEffect(() => {
    if (held) return;
    const timer = setTimeout(() => onDone(item.id), duration);
    return () => clearTimeout(timer);
  }, [held, duration, item.id, onDone]);
  return (
    <li
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      className="pointer-events-auto flex animate-enter items-center gap-2.5 rounded-xl border border-border bg-raised py-2 pr-2 pl-3 text-sm text-foreground shadow-2"
    >
      <Icon name={ICONS[tone]} size={16} className={TONE[tone].ink} />
      <span className="min-w-0 flex-1 py-1">{item.message}</span>
      {item.action && (
        <button
          type="button"
          onClick={() => {
            item.action?.run();
            onDone(item.id);
          }}
          className="inline-flex min-h-(--control-sm) items-center gap-1.5 rounded-md px-2.5 text-meta font-semibold text-accent-text hover:bg-accent-soft"
        >
          {item.action.label}
        </button>
      )}
      <button
        type="button"
        aria-label="Dismiss"
        onClick={() => onDone(item.id)}
        className="grid size-(--control-sm) shrink-0 place-items-center rounded-md text-subtle hover:bg-sunken hover:text-foreground"
      >
        <Icon name="x" size={16} />
      </button>
    </li>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const next = useRef(1);
  const push = useCallback((input: ToastInput) => {
    const id = next.current++;
    setItems((list) => [...list, { ...input, id }].slice(-MAX));
  }, []);
  const done = useCallback((id: number) => setItems((list) => list.filter((t) => t.id !== id)), []);
  const value = useMemo(() => push, [push]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      <ol
        role="status"
        aria-live="polite"
        aria-label="Notifications"
        className={cx(
          "pointer-events-none fixed inset-x-4 bottom-[calc(var(--tabbar)+env(safe-area-inset-bottom)+0.75rem)] short:bottom-3 z-(--z-toast) grid gap-2 sm:left-auto sm:w-96 lg:right-6 lg:bottom-6",
          items.length === 0 && "sr-only",
        )}
      >
        {items.map((item) => (
          <ToastRow key={item.id} item={item} onDone={done} />
        ))}
      </ol>
    </ToastContext.Provider>
  );
}
