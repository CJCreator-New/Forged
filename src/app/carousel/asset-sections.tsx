import { Alert, Button, Field, Icon, Skeleton, SkeletonText, StatusText, Switch, TextInput, cx } from "@/components/ui";
import { ErrorWithRetry, FileInput } from "./section";
import type { IconSearchState } from "./use-icon-search";
import type { LogoInfo } from "./use-logo";

type IconProps = { icons: IconSearchState; on: boolean; disabled: boolean; onToggle: () => void };

export function IconSection({ icons, on, disabled, onToggle }: IconProps) {
  const open = icons.busy || icons.note !== "" || icons.failure !== "" || icons.names.length > 0;
  return (
    <div className="grid grid-cols-1 gap-4">
      <Switch id="sw-icons" on={on} label="Add icons to slides" help="Each slide keeps the icon the model picks for it." disabled={disabled} onToggle={onToggle} />
      <form onSubmit={icons.search}>
        <div className="flex flex-wrap items-end gap-2">
          <Field id="i-q" label="Search icons" className="min-w-0 flex-1 basis-48">
            <TextInput value={icons.q} maxLength={60} placeholder="e.g. chart" onChange={(e) => icons.setQ(e.target.value)} />
          </Field>
          <Button type="submit" variant="secondary" icon="search" loading={icons.busy}>
            Search
          </Button>
        </div>
        <p className="mt-1.5 text-meta text-subtle">Finds icon names only. Pick a name to search for more like it.</p>
        <div className={cx(open && "mt-3 h-44 overflow-y-auto rounded-lg border border-border bg-sunken p-3")}>
          <StatusText>{icons.note}</StatusText>
          <Alert mode="live">
            {icons.failure && <ErrorWithRetry message={icons.failure} label="Retry search" disabled={icons.busy} onRetry={icons.find} />}
          </Alert>
          {icons.busy && icons.names.length === 0 && <SkeletonText lines={4} />}
          {icons.names.length > 0 && (
            <ul aria-label="Matching icon names" className="flex flex-wrap gap-2">
              {icons.names.map((n) => (
                <li key={n}>
                  <Button type="button" variant="secondary" size="sm" append="font-mono" onClick={() => icons.setQ(n)}>
                    {n}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </form>
    </div>
  );
}

type LogoProps = {
  logo: LogoInfo;
  on: boolean;
  loaded: boolean;
  logoError: string;
  uploading: boolean;
  disabled: boolean;
  onToggle: () => void;
  onUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
};

export function LogoSection({ logo, on, loaded, logoError, uploading, disabled, onToggle, onUpload }: LogoProps) {
  return (
    <div className="grid grid-cols-1 gap-4">
      <Switch id="sw-logo" on={on} label="Add the logo to slides" help="The preview marks where the logo goes." disabled={!loaded} onToggle={onToggle} />
      <div className="flex min-h-6 items-center gap-2 text-sm">
        {!loaded ? (
          <Skeleton className="h-4 w-40" />
        ) : logo.present ? (
          <>
            <Icon name="circle-check" size={16} className="text-success-text" />
            <span className="text-foreground">A {String(logo.kind).toUpperCase()} logo is in place.</span>
          </>
        ) : (
          <span className="text-muted">No logo yet.</span>
        )}
      </div>
      <Field id="l-file" label="Logo file" help="PNG or SVG, up to 2 MB. A new upload replaces the current logo." error={logoError}>
        <FileInput accept=".png,.svg" onChange={onUpload} disabled={disabled} />
      </Field>
      <StatusText className="not-empty:-mt-2">{uploading ? "Uploading the logo…" : ""}</StatusText>
    </div>
  );
}
