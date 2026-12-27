import type { InputHTMLAttributes, ReactNode } from "react";
import { CHECKBOX, cx } from "./tokens";

export type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "className" | "children"> & {
  look?: keyof typeof CHECKBOX.label;
  box?: keyof typeof CHECKBOX.input;
  className?: string;
  spanText?: boolean;
  help?: ReactNode;
  children?: ReactNode;
};

export function Checkbox({ look, box = "plain", className, spanText, help, children, ...input }: CheckboxProps) {
  if (look !== undefined) {
    return (
      <label className={cx(className, CHECKBOX.label[look])}>
        <input type="checkbox" {...input} className={CHECKBOX.input[box]} />
        {spanText ? <span>{children}</span> : children}
      </label>
    );
  }
  return (
    <label className={cx("flex min-h-(--control) items-start gap-2.5 py-2 text-sm text-foreground has-disabled:opacity-60", className)}>
      <input type="checkbox" {...input} className={cx(CHECKBOX.input.plain, "mt-px")} />
      <span className="min-w-0">
        <span className="font-medium">{children}</span>
        {help && <span className="block text-meta text-subtle">{help}</span>}
      </span>
    </label>
  );
}
