import type { ReactNode } from "react";
import { cx, LABEL, type LabelLook } from "./tokens";

export type FieldProps = {
  id: string;
  label: ReactNode;
  look: LabelLook;
  /** Classes before the label look (one copy uses "mt-3 block ..."). */
  labelClassName?: string;
  /** Wrapper div classes; without it the label and control render as siblings. */
  wrap?: string;
  /** The control; give it the same id. */
  children?: ReactNode;
};

export function Field({ id, label, look, labelClassName, wrap, children }: FieldProps) {
  const body = (
    <>
      <label htmlFor={id} className={cx(labelClassName, LABEL[look])}>
        {label}
      </label>
      {children}
    </>
  );
  return wrap === undefined ? body : <div className={wrap}>{body}</div>;
}
