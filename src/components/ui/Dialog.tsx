"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { Icon } from "./Icon";
import { cx } from "./tokens";

export type DialogProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
  children?: ReactNode;
};

const WIDTH = { sm: "sm:max-w-md", md: "sm:max-w-xl", lg: "sm:max-w-3xl" } as const;

export function shouldCloseOnBackdropClick(pressedOnBackdrop: boolean, target: EventTarget | null, dialog: EventTarget | null): boolean {
  return pressedOnBackdrop && dialog !== null && target === dialog;
}

export function Dialog({ open, onClose, title, description, footer, size = "md", children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const pressedOnBackdrop = useRef(false);
  const titleId = useId();
  const descId = useId();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onClose={onClose}
      onPointerDown={(e) => {
        pressedOnBackdrop.current = e.target === ref.current;
      }}
      onClick={(e) => {
        const shouldClose = shouldCloseOnBackdropClick(pressedOnBackdrop.current, e.target, ref.current);
        pressedOnBackdrop.current = false;
        if (shouldClose) onClose();
      }}
      className={cx(
        "pop z-(--z-dialog) m-auto max-h-[min(44rem,calc(100dvh-2rem))] w-full max-w-none overflow-hidden rounded-2xl border border-border bg-raised p-0 text-foreground shadow-3 max-sm:mb-0 max-sm:rounded-b-none",
        WIDTH[size],
      )}
    >
      {open && (
        <div className="flex max-h-[inherit] flex-col">
          <header className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
            <div className="min-w-0">
              <h2 id={titleId} className="text-lg font-semibold">
                {title}
              </h2>
              {description && (
                <p id={descId} className="mt-0.5 text-meta text-subtle">
                  {description}
                </p>
              )}
            </div>
            <button type="button" aria-label="Close" onClick={onClose} className="-mr-2 grid size-(--control) shrink-0 place-items-center rounded-lg text-subtle hover:bg-sunken hover:text-foreground">
              <Icon name="x" />
            </button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
          {footer && <footer className="safe-bottom flex flex-wrap justify-end gap-2 border-t border-border bg-sunken px-5 py-3">{footer}</footer>}
        </div>
      )}
    </dialog>
  );
}
