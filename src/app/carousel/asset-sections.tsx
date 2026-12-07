import { Button, Field, StatusText, TextInput, focusRingOffset as focusRing } from "@/components/ui";
import { Section } from "./section";
import type { IconSearchState } from "./use-icon-search";
import type { LogoInfo } from "./use-logo";

export function IconSection({ icons }: { icons: IconSearchState }) {
  return (
    <Section id="ic" title="4. Icon finder">
      <p className="mt-1 text-xs text-muted">Shows icon names only. Use the name in a slide.</p>
      <form onSubmit={icons.search} className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
        <Field id="i-q" label="Search icons" look="block-mb" wrap="flex-1">
          <TextInput look="offset" id="i-q" value={icons.q} maxLength={60} onChange={(e) => icons.setQ(e.target.value)} />
        </Field>
        <Button type="submit" variant="secondary-38-offset" disabled={icons.busy}>
          {icons.busy ? "Searching..." : "Search"}
        </Button>
      </form>
      <StatusText className="mt-2" size="xs">
        {icons.iconNote}
      </StatusText>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {icons.names.map((n) => (
          <Button key={n} type="button" variant="secondary-38-offset" append="px-2.5 py-1 text-xs" onClick={() => icons.setQ(n)}>
            {n}
          </Button>
        ))}
      </div>
    </Section>
  );
}

type LogoProps = { logo: LogoInfo; logoMsg: string; disabled: boolean; onUpload: (e: React.ChangeEvent<HTMLInputElement>) => void };

export function LogoSection({ logo, logoMsg, disabled, onUpload }: LogoProps) {
  return (
    <Section id="lg" title="5. Logo">
      <p className="mt-2 text-sm text-foreground">
        {logo.present ? (
          <span className="inline-flex items-center gap-1.5 text-success-text">A {String(logo.kind).toUpperCase()} logo is in place.</span>
        ) : (
          <span className="text-muted">No logo yet.</span>
        )}
      </p>
      <Field id="l-file" label="Choose a PNG or SVG file (up to 2 MB)" look="block" labelClassName="mt-3">
        <input
          id="l-file"
          type="file"
          accept=".png,.svg"
          onChange={onUpload}
          disabled={disabled}
          className={`mt-1.5 block w-full text-xs text-muted file:mr-3 file:min-h-[34px] file:rounded-md file:border file:border-border-strong file:bg-background file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-foreground hover:file:bg-surface-elevated ${focusRing}`}
        />
      </Field>
      <p className="mt-2 text-xs text-muted">Uploading a new logo replaces the old one.</p>
      <StatusText className="mt-2" size="xs" ink="foreground">
        {logoMsg}
      </StatusText>
    </Section>
  );
}
