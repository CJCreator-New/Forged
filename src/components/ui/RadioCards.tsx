import type { ReactNode } from "react";
import { cx, RADIO, type RadioLook } from "./tokens";

export type RadioOption<V extends string | number> = { value: V; label: ReactNode; swatch?: readonly string[] };

export type RadioCardsProps<V extends string | number> = {
  name: string;
  value: V;
  options: readonly RadioOption<V>[];
  onChange: (value: V) => void;
  look: RadioLook;
  /** Wrapper classes: "mt-2 flex flex-wrap gap-2" (carousel), "mt-3 flex flex-wrap gap-2.5" (settings theme), "mt-2 flex flex-col gap-1.5" (styling). */
  className: string;
  /** Settings passes it; carousel does not render the attribute at all. */
  disabled?: boolean;
};

/**
 * Radio group rendered as labels around native radios.
 * Card looks: carousel-flow.tsx:95, 482; settings-flow.tsx:531, 751, 787. Plain: settings-flow.tsx:577, 596, 615.
 * The swatch strip sits between the input and the label text (carousel-flow.tsx:498, settings-flow.tsx:546).
 */
export function RadioCards<V extends string | number>({ name, value, options, onChange, look, className, disabled }: RadioCardsProps<V>) {
  return (
    <div className={className}>
      {options.map((opt) => {
        const active = value === opt.value;
        const state = look === "plain" ? undefined : active ? RADIO.active : RADIO.idle;
        return (
          <label key={opt.value} className={cx(RADIO.label[look], state)}>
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
