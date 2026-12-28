import type { ReactNode } from "react";
import { cx, RADIO } from "./tokens";

export type RadioOption<V extends string | number> = { value: V; label: ReactNode; swatch?: readonly string[] };

export type RadioCardsProps<V extends string | number> = {
  name: string;
  value: V;
  options: readonly RadioOption<V>[];
  onChange: (value: V) => void;
  className?: string;
  disabled?: boolean;
};

export function RadioCards<V extends string | number>({ name, value, options, onChange, className = "flex flex-wrap gap-2", disabled }: RadioCardsProps<V>) {
  return (
    <div className={className}>
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <label key={opt.value} className={cx(RADIO.label, active ? RADIO.active : RADIO.idle)}>
            <input
              type="radio"
              name={name}
              value={opt.value}
              checked={active}
              disabled={disabled}
              onChange={() => onChange(opt.value)}
              className={RADIO.input}
            />
            {opt.swatch && (
              <span aria-hidden="true" className={RADIO.swatchWrap}>
                {opt.swatch.map((c) => (
                  <span key={c} className={RADIO.swatch} style={{ background: c }} />
                ))}
              </span>
            )}
            {opt.label}
          </label>
        );
      })}
    </div>
  );
}
