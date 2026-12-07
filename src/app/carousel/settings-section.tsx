import { Alert, Button, Checkbox, StatusText } from "@/components/ui";
import { CARDS, CORNERS, PADDINGS, THEMES, type CarouselSettings } from "./options";
import { Radios, Section } from "./section";

type Props = {
  settings: CarouselSettings;
  update: <K extends keyof CarouselSettings>(key: K, value: CarouselSettings[K]) => void;
  loaded: boolean;
  isBusy: boolean;
  saving: boolean;
  saveMsg: string;
  onSave: () => void;
};

const SWITCHES = [
  ["render", "Carousel rendering on"],
  ["icons", "Icons on"],
  ["logoOn", "Logo on"],
] as const;

export function SettingsSection({ settings, update, loaded, isBusy, saving, saveMsg, onSave }: Props) {
  return (
    <Section id="sw" title="1. Switches and look" side={<span className="text-xs text-muted">Saved defaults</span>}>
      {loaded && !settings.render && (
        <Alert mode="bare" role="note" tone="warning" className="mt-3" pad="px-3 py-2.5">
          Rendering is off. Turn it on to make slide images.
        </Alert>
      )}
      <div className="mt-4 flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {SWITCHES.map(([key, label]) => (
            <Checkbox key={label} look="card" box="plain" checked={settings[key]} disabled={!loaded} onChange={(e) => update(key, e.target.checked)}>
              {label}
            </Checkbox>
          ))}
        </div>
        <Radios legend="Theme" name="theme" options={THEMES} value={settings.theme} onChange={(v) => update("theme", v)} disabled={!loaded} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Radios legend="Corners" name="corner" options={CORNERS} value={settings.corner} onChange={(v) => update("corner", v)} disabled={!loaded} />
          <Radios legend="Card style" name="card" options={CARDS} value={settings.card} onChange={(v) => update("card", v)} disabled={!loaded} />
        </div>
        <Radios legend="Padding" name="padding" options={PADDINGS} value={settings.padding} onChange={(v) => update("padding", v)} disabled={!loaded} />
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Button type="button" variant="primary-offset" onClick={onSave} disabled={isBusy || !loaded}>
            {saving ? "Saving..." : "Save these choices"}
          </Button>
          <StatusText ink="success">{saveMsg}</StatusText>
        </div>
      </div>
    </Section>
  );
}
