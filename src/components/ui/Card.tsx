import type { HTMLAttributes } from "react";
import { cls, cx } from "./tokens";

type CardTag = "div" | "section" | "article" | "fieldset" | "aside" | "li";

export type CardProps = HTMLAttributes<HTMLElement> & {
  as?: CardTag;
  /** Padding exactly as the screen wrote it: "p-5", "p-4", "p-4 sm:p-5", "px-4 py-3", "p-3.5". */
  pad?: string;
  /** Classes before the surface, e.g. "mt-6" or "flex flex-wrap items-center gap-2". */
  className?: string;
  /** Classes after the padding, e.g. "text-foreground", "text-sm text-muted", "shadow-sm". */
  append?: string;
};

/** `rounded-xl border border-border bg-surface`: carousel-flow.tsx:407 (cardPanel), voice-flow.tsx:107 and 26 more. */
export function Card({ as: Tag = "div", pad, className, append, ...rest }: CardProps) {
  return <Tag {...rest} className={cx(className, cls.card, pad, append)} />;
}
