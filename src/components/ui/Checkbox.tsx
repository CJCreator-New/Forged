import type { InputHTMLAttributes, ReactNode } from "react";
import { CHECKBOX, cx } from "./tokens";

export type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "className" | "children"> & {
  look: keyof typeof CHECKBOX.label;
  box: keyof typeof CHECKBOX.input;
  /** Classes before the label look (week-flow.tsx:708 "mt-4"). */
  className?: string;
  /** Wrap the text in a <span> (week-flow.tsx:715, post-card.tsx:306). */
  spanText?: boolean;
  children?: ReactNode;
};

/** <label><input type=checkbox/>text</label>. Looks: see CHECKBOX in tokens.ts. */
export function Checkbox({ look, box, className, spanText, children, ...input }: CheckboxProps) {
  return (
    <label className={cx(className, CHECKBOX.label[look])}>
      <input type="checkbox" {...input} className={CHECKBOX.input[box]} />
      {spanText ? <span>{children}</span> : children}
    </label>
  );
}
