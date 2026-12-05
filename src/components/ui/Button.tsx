import type { ButtonHTMLAttributes } from "react";
import { BUTTON, cx, type ButtonVariant } from "./tokens";

export type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "className"> & {
  /** Required: an untyped button inside a form submits it. */
  type: "button" | "submit";
  variant: ButtonVariant;
  /** Classes placed before the variant (post-card.tsx:384 "ml-auto", result-card.tsx:797 "mt-3"). */
  className?: string;
  /** Classes placed after the variant (carousel-flow.tsx:767 appends "px-2.5 py-1 text-xs"). */
  append?: string;
};

export function Button({ type, variant, className, append, ...rest }: ButtonProps) {
  return <button type={type} {...rest} className={cx(className, BUTTON[variant], append)} />;
}
