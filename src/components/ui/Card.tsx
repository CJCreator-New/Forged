import type { HTMLAttributes } from "react";
import { cls, cx } from "./tokens";

type CardTag = "div" | "section" | "article" | "fieldset" | "aside" | "li" | "form";

export type CardProps = HTMLAttributes<HTMLElement> & {
  as?: CardTag;
  pad?: string;
  className?: string;
  append?: string;
};

export function Card({ as: Tag = "div", pad, className, append, ...rest }: CardProps) {
  return <Tag {...rest} className={cx(className, cls.card, pad, append)} />;
}
