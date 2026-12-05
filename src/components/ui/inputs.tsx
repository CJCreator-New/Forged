import type { InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cx, INPUT, type InputLook } from "./tokens";

type Look = {
  look: InputLook;
  /** Classes before the look (week-flow.tsx:777 "w-full leading-relaxed"). */
  className?: string;
  /** Classes after the look (carousel-flow.tsx:588 "font-mono"). */
  append?: string;
};

export type TextInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "className"> & Look;
export type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, "className"> & Look;
export type TextAreaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "className"> & Look;

/** Any <input> that is not a checkbox or radio: text, number, date. Pass `type` as the screen did (or omit it). */
export function TextInput({ look, className, append, ...rest }: TextInputProps) {
  return <input {...rest} className={cx(className, INPUT[look], append)} />;
}

export function Select({ look, className, append, ...rest }: SelectProps) {
  return <select {...rest} className={cx(className, INPUT[look], append)} />;
}

export function TextArea({ look, className, append, ...rest }: TextAreaProps) {
  return <textarea {...rest} className={cx(className, INPUT[look], append)} />;
}
