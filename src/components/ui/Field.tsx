import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { Icon } from "./Icon";
import { cx, LABEL, type LabelLook } from "./tokens";

export type FieldProps = {
  id: string;
  label: ReactNode;
  look?: LabelLook;
  labelClassName?: string;
  wrap?: string;
  help?: ReactNode;
  error?: ReactNode;
  optional?: boolean;
  className?: string;
  children?: ReactNode;
};

type ControlProps = { id?: string; "aria-describedby"?: string; "aria-invalid"?: boolean };

export function fieldIds(id: string) {
  return { help: `${id}-help`, error: `${id}-error` };
}

export function Field({ id, label, look, labelClassName, wrap, help, error, optional, className, children }: FieldProps) {
  if (look !== undefined) {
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
  const ids = fieldIds(id);
  const hasError = error !== undefined && error !== null && error !== false && error !== "";
  const described = cx(help ? ids.help : null, hasError ? ids.error : null) || undefined;
  const control = isValidElement(children)
    ? cloneElement(children as ReactElement<ControlProps>, {
        id,
        "aria-describedby": cx((children as ReactElement<ControlProps>).props["aria-describedby"], described) || undefined,
        "aria-invalid": hasError || undefined,
      })
    : children;
  return (
    <div className={cx("grid gap-1.5", className)}>
      <label htmlFor={id} className={cx(LABEL.field, labelClassName)}>
        {label}
        {optional && <span className="ml-1.5 font-normal text-subtle">Optional</span>}
      </label>
      {control}
      {help && (
        <p id={ids.help} className="text-meta text-subtle">
          {help}
        </p>
      )}
      {hasError && (
        <p id={ids.error} role="alert" className="flex items-start gap-1.5 text-meta text-danger-text">
          <Icon name="circle-alert" size={14} className="mt-0.5" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
