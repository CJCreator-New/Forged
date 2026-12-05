import type { InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cx, INPUT, type InputLook } from "./tokens";

type Look = {
  look: InputLook;
  className?: string;
  append?: string;
};

export type TextInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "className"> & Look;
export type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, "className"> & Look;
export type TextAreaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "className"> & Look;

export function TextInput({ look, className, append, ...rest }: TextInputProps) {
  return <input {...rest} className={cx(className, INPUT[look], append)} />;
}

export function Select({ look, className, append, ...rest }: SelectProps) {
  return <select {...rest} className={cx(className, INPUT[look], append)} />;
}

export function TextArea({ look, className, append, ...rest }: TextAreaProps) {
  return <textarea {...rest} className={cx(className, INPUT[look], append)} />;
}
