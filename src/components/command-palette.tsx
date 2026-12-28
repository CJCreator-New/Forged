"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Icon, Kbd, cx, type IconName } from "./ui";
import { shouldCloseOnBackdropClick } from "./ui/Dialog";

export type Command = {
  id: string;
  label: string;
  group: string;
  icon: IconName;
  hint?: string;
  keywords?: string;
  run: () => void;
};

export type CommandPaletteProps = {
  open: boolean;
  onClose: () => void;
  commands: readonly Command[];
  fallback?: (query: string) => Command;
};

export function filterCommands(commands: readonly Command[], query: string): Command[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...commands];
  return commands.filter((c) => `${c.label} ${c.group} ${c.keywords ?? ""}`.toLowerCase().includes(q));
}

export function scrollOptionIntoView(el: { scrollIntoView?: (options?: ScrollIntoViewOptions) => void } | null | undefined) {
  el?.scrollIntoView?.({ block: "nearest" });
}

export function CommandPalette({ open, onClose, commands, fallback }: CommandPaletteProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const activeItemRef = useRef<HTMLLIElement>(null);
  const pressedOnBackdrop = useRef(false);
  const scrollOnActiveChange = useRef(false);
  const listId = useId();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  const results = useMemo(() => {
    const matched = filterCommands(commands, query);
    const q = query.trim();
    return q && fallback ? [...matched, fallback(q)] : matched;
  }, [commands, query, fallback]);
  const current = Math.min(active, Math.max(results.length - 1, 0));

  useEffect(() => {
    if (!open || !scrollOnActiveChange.current) return;
    scrollOnActiveChange.current = false;
    scrollOptionIntoView(activeItemRef.current);
  }, [open, current, query]);

  function close() {
    setQuery("");
    setActive(0);
    onClose();
  }

  function run(cmd: Command | undefined) {
    if (!cmd) return;
    close();
    cmd.run();
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      scrollOnActiveChange.current = true;
      setActive(results.length ? (current + 1) % results.length : 0);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      scrollOnActiveChange.current = true;
      setActive(results.length ? (current - 1 + results.length) % results.length : 0);
    } else if (e.key === "Enter") {
      e.preventDefault();
      run(results[current]);
    }
  }

  return (
    <dialog
      ref={ref}
      aria-label="Jump to"
      onClose={close}
      onPointerDown={(e) => {
        pressedOnBackdrop.current = e.target === ref.current;
      }}
      onClick={(e) => {
        const shouldClose = shouldCloseOnBackdropClick(pressedOnBackdrop.current, e.target, ref.current);
        pressedOnBackdrop.current = false;
        if (shouldClose) close();
      }}
      className="pop z-(--z-dialog) mx-auto mt-[12vh] mb-auto w-[calc(100vw-2rem)] max-w-xl overflow-hidden rounded-2xl border border-border bg-raised p-0 text-foreground shadow-3"
    >
      {open && (
        <div className="flex max-h-[min(28rem,70dvh)] flex-col">
          <div className="flex items-center gap-3 border-b border-border px-4">
            <Icon name="search" className="text-subtle" />
            <input
              autoFocus
              role="combobox"
              aria-label="Search screens and actions"
              aria-expanded="true"
              aria-controls={listId}
              aria-activedescendant={results[current] ? `${listId}-${results[current].id}` : undefined}
              aria-autocomplete="list"
              value={query}
              onChange={(e) => {
                scrollOnActiveChange.current = true;
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
              placeholder="Go to a screen, or type a topic to draft"
              className="min-h-13 min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-subtle"
            />
            <Kbd>Esc</Kbd>
          </div>
          <ul id={listId} role="listbox" aria-label="Results" className="min-h-0 flex-1 overflow-y-auto p-2">
            {results.length === 0 && <li className="px-3 py-6 text-center text-sm text-subtle">No screen or action matches. Try “daily”, “week” or “theme”.</li>}
            {results.map((cmd, i) => (
              <li
                key={cmd.id}
                ref={i === current ? activeItemRef : null}
                id={`${listId}-${cmd.id}`}
                role="option"
                aria-selected={i === current}
                onPointerMove={() => setActive(i)}
                onClick={() => run(cmd)}
                className={cx(
                  "flex min-h-(--control) cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm",
                  i === current ? "bg-accent-soft text-foreground forced-colors:outline-2" : "text-muted",
                )}
              >
                <Icon name={cmd.icon} className={i === current ? "text-accent-text" : "text-subtle"} />
                <span className="min-w-0 flex-1 truncate font-medium">{cmd.label}</span>
                <span className="text-xs text-subtle">{cmd.hint ?? cmd.group}</span>
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-4 border-t border-border bg-sunken px-4 py-2 text-xs text-subtle max-sm:hidden">
            <span className="flex items-center gap-1.5">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd> Move
            </span>
            <span className="flex items-center gap-1.5">
              <Kbd>Enter</Kbd> Open
            </span>
          </div>
        </div>
      )}
    </dialog>
  );
}
