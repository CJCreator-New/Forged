import { Button, Field, TextInput } from "@/components/ui";
import type { Colors as Palette } from "@/lib/deck/themes";
import { COLOR_FIELDS, EMPTY_COLORS, isBadColor, type ColorInputs } from "./options";

type Props = { colors: ColorInputs; onChange: (colors: ColorInputs) => void; palette: Palette; basePalette: Palette };

export function ColorOverrides({ colors, onChange, palette, basePalette }: Props) {
  const untouched = COLOR_FIELDS.every(([k]) => colors[k] === "");
  return (
    <div className="grid grid-cols-1 gap-4">
      <p className="text-meta text-subtle">
        Six characters after the #, like <span className="font-mono text-xs">#1a2b3c</span>. An empty field keeps the theme colour. Overrides apply to the next deck and are
        not saved as defaults.
      </p>
      <div className="grid grid-cols-1 items-start gap-4 @sm:grid-cols-2">
        {COLOR_FIELDS.map(([k, label]) => (
          <Field
            key={k}
            id={`c-${k}`}
            label={
              <span className="flex items-center gap-2">
                <span aria-hidden="true" className="size-4 shrink-0 rounded-xs border border-border-strong" style={{ backgroundColor: palette[k] }} />
                {label}
              </span>
            }
            error={isBadColor(colors[k]) && "Use six characters after the #, like #1a2b3c."}
          >
            <TextInput
              append="font-mono"
              value={colors[k]}
              maxLength={7}
              placeholder={basePalette[k]}
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
              onChange={(e) => onChange({ ...colors, [k]: e.target.value })}
            />
          </Field>
        ))}
      </div>
      <div>
        <Button type="button" variant="ghost" size="sm" icon="rotate-ccw" disabled={untouched} onClick={() => onChange(EMPTY_COLORS)}>
          Clear colour overrides
        </Button>
      </div>
    </div>
  );
}
