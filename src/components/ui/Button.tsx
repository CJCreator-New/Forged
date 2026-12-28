import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Icon, Spinner, type IconName } from "./Icon";
import { buttonClass, cx, iconButtonClass, type ButtonKind, type ButtonSize, type ButtonVariant } from "./tokens";

export type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "className"> & {
  type: "button" | "submit";
  variant: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  loading?: boolean;
  className?: string;
  append?: string;
};

export function Button({ type, variant, size, icon, loading, className, append, children, disabled, ...rest }: ButtonProps) {
  return (
    <button type={type} {...rest} disabled={disabled || loading} aria-busy={loading || undefined} className={cx(className, buttonClass(variant, size), append)}>
      {loading ? <Spinner /> : icon ? <Icon name={icon} size={16} /> : null}
      {children}
    </button>
  );
}

export type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "className" | "children" | "aria-label"> & {
  label: string;
  icon: IconName;
  variant?: ButtonKind;
  size?: ButtonSize;
  tip?: boolean;
  tipSide?: "top" | "bottom";
  tipAlign?: "center" | "start" | "end";
  className?: string;
  children?: ReactNode;
};

export function IconButton({ label, icon, variant = "ghost", size = "md", tip = true, tipSide, tipAlign, className, children, ...rest }: IconButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      aria-label={label}
      data-tip={tip ? label : undefined}
      data-tip-side={tip && tipSide === "bottom" ? "bottom" : undefined}
      data-tip-align={tip && tipAlign && tipAlign !== "center" ? tipAlign : undefined}
      className={cx(className, iconButtonClass(variant, size))}
    >
      <Icon name={icon} size={size === "sm" ? 16 : 18} />
      {children}
    </button>
  );
}
