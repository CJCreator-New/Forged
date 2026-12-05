import type { ButtonHTMLAttributes } from "react";
import { BUTTON, cx, type ButtonVariant } from "./tokens";

export type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "className"> & {
  type: "button" | "submit";
  variant: ButtonVariant;
  className?: string;
  append?: string;
};

export function Button({ type, variant, className, append, ...rest }: ButtonProps) {
  return <button type={type} {...rest} className={cx(className, BUTTON[variant], append)} />;
}
