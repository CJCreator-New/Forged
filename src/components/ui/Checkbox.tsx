import type { InputHTMLAttributes, ReactNode } from "react";
import { CHECKBOX, cx } from "./tokens";

export type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "className" | "children"> & {
  look: keyof typeof CHECKBOX.label;
  box: keyof typeof CHECKBOX.input;
  className?: string;
  spanText?: boolean;
  children?: ReactNode;
};

export function Checkbox({ look, box, className, spanText, children, ...input }: CheckboxProps) {
  return (
    <label className={cx(className, CHECKBOX.label[look])}>
      <input type="checkbox" {...input} className={CHECKBOX.input[box]} />
      {spanText ? <span>{children}</span> : children}
    </label>
  );
}
