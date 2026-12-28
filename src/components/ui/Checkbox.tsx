import type { InputHTMLAttributes, ReactNode } from "react";
import { CHECK_INPUT, cx } from "./tokens";

export type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "className" | "children"> & {
  className?: string;
  help?: ReactNode;
  children?: ReactNode;
};

export function Checkbox({ className, help, children, ...input }: CheckboxProps) {
  return (
    <label className={cx("flex min-h-(--control) items-start gap-2.5 py-2 text-sm text-foreground has-disabled:opacity-60", className)}>
      <input type="checkbox" {...input} className={cx(CHECK_INPUT, "mt-px")} />
      <span className="min-w-0">
        <span className="font-medium">{children}</span>
        {help && <span className="block text-meta text-subtle">{help}</span>}
      </span>
    </label>
  );
}
