import type { InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { controlClass, cx, INPUT, TEXTAREA, type ControlSize, type InputLook } from "./tokens";

type Look = {
  look?: InputLook;
  size?: ControlSize;
  className?: string;
  append?: string;
};

export type TextInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "className" | "size"> & Look;
export type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, "className" | "size"> & Look;
export type TextAreaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "className"> & Omit<Look, "size">;

export function TextInput({ look, size, className, append, ...rest }: TextInputProps) {
  return <input {...rest} className={cx(className, look ? INPUT[look] : cx(controlClass(size), "w-full"), append)} />;
}

export function Select({ look, size, className, append, ...rest }: SelectProps) {
  return <select {...rest} className={cx(className, look ? INPUT[look] : controlClass(size), append)} />;
}

export function TextArea({ look, className, append, ...rest }: TextAreaProps) {
  return <textarea {...rest} className={cx(className, look ? INPUT[look] : TEXTAREA, append)} />;
}
