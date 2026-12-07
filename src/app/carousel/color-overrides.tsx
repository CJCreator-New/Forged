import { Field, TextInput } from "@/components/ui";
import type { Colors as Palette } from "@/lib/deck/themes";
import { COLOR_FIELDS, isBadColor, type ColorInputs } from "./options";

type Props = { colors: ColorInputs; onChange: (colors: ColorInputs) => void; palette: Palette; basePalette: Palette };

export function ColorOverrides({ colors, onChange, palette, basePalette }: Props) {
  return (
    <fieldset className="min-w-0 pt-1">
      <legend className="text-xs font-medium uppercase tracking-wider text-muted">Colour overrides (optional, like #1a2b3c)</legend>
      <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {COLOR_FIELDS.map(([k, label]) => {
          const invalid = isBadColor(colors[k]);
          return (
            <div key={k}>
              <Field id={`c-${k}`} label={label} look="block-mb-plain">
                <div className="flex items-center gap-2">
                  <span aria-hidden="true" className="h-9 w-9 shrink-0 rounded-md border border-border-strong" style={{ backgroundColor: palette[k] }} />
                  <TextInput
                    look="offset"
                    append="font-mono"
                    id={`c-${k}`}
                    value={colors[k]}
                    maxLength={7}
                    placeholder={basePalette[k]}
                    aria-invalid={invalid}
                    aria-describedby={invalid ? `c-${k}-err` : undefined}
                    onChange={(e) => onChange({ ...colors, [k]: e.target.value })}
                  />
                </div>
              </Field>
              {invalid && (
                <p id={`c-${k}-err`} className="mt-1 text-xs text-danger-text">
                  Use six characters after the #, like #1a2b3c.
                </p>
              )}
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}
