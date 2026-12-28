import type { InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { controlClass, cx, TEXTAREA, type ControlSize } from "./tokens";

type Sizing = {
  size?: ControlSize;
  className?: string;
  append?: string;
};

export type TextInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "className" | "size"> & Sizing;
export type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, "className" | "size"> & Sizing;
export type TextAreaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "className"> & Omit<Sizing, "size">;

export function TextInput({ size, className, append, ...rest }: TextInputProps) {
  return <input {...rest} className={cx(className, controlClass(size), "w-full", append)} />;
}

export function Select({ size, className, append, ...rest }: SelectProps) {
  return <select {...rest} className={cx(className, controlClass(size), append)} />;
}

export function TextArea({ className, append, ...rest }: TextAreaProps) {
  return <textarea {...rest} className={cx(className, TEXTAREA, append)} />;
}
