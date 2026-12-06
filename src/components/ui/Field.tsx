import type { ReactNode } from "react";
import { cx, LABEL, type LabelLook } from "./tokens";

export type FieldProps = {
  id: string;
  label: ReactNode;
  look: LabelLook;
  labelClassName?: string;
  wrap?: string;
  children?: ReactNode;
};

export function Field({ id, label, look, labelClassName, wrap, children }: FieldProps) {
  const body = (
    <>
      <label htmlFor={id} className={cx(labelClassName, LABEL[look]) || undefined}>
        {label}
      </label>
      {children}
    </>
  );
  return wrap === undefined ? body : <div className={wrap}>{body}</div>;
}
