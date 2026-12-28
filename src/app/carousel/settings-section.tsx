"use client";

import { useState, type ReactNode, type Ref } from "react";
import { Badge, Button, Disclosure, Icon, RadioCards, Skeleton, Switch, cx } from "@/components/ui";
import type { Colors as Palette } from "@/lib/deck/themes";
import { IconSection, LogoSection } from "./asset-sections";
import { ColorOverrides } from "./color-overrides";
import { CARDS, CORNERS, GATE_HELP, PADDINGS, THEMES, colorSummary, logoSummary, type CarouselSettings, type ColorInputs, type RenderGate } from "./options";
import { Choice, GROUP_LABEL, Panel } from "./section";
import type { IconSearchState } from "./use-icon-search";
import type { LogoState } from "./use-logo";

type Props = {
  headingRef: Ref<HTMLHeadingElement>;
  settings: CarouselSettings;
  update: <K extends keyof CarouselSettings>(key: K, value: CarouselSettings[K]) => void;
  gate: RenderGate;
  colors: ColorInputs;
  onColors: (colors: ColorInputs) => void;
  palette: Palette;
  basePalette: Palette;
  logo: Pick<LogoState, "logo" | "logoError" | "uploadLogo">;
  icons: IconSearchState;
  loaded: boolean;
  isBusy: boolean;
  saving: boolean;
  uploading: boolean;
  error: ReactNode;
  onSave: () => void;
  onContinue: () => void;
};

const META = "text-meta font-normal text-subtle";
const ROW = "py-1";
const BODY = "pb-4";

export function LookPanel(p: Props) {
  const { settings, update, gate, loaded } = p;
  const colours = colorSummary(p.colors);
  const [startOpen] = useState(() => ({ colours: Object.values(p.colors).some((v) => v !== ""), render: gate !== "on" }));

  return (
    <Panel id="stage-look" title="Choose the look" description="Styles the live preview and the next deck you make." headingRef={p.headingRef}>
      <div className="grid grid-cols-1 gap-4">
        <div className="grid gap-2 @md:grid-cols-[7rem_minmax(0,1fr)] @md:gap-4">
          <p id="look-theme" className={cx(GROUP_LABEL, "@md:pt-3")}>
            Slide theme
          </p>
          <div role="radiogroup" aria-labelledby="look-theme">
            <RadioCards name="carousel-theme" className="grid grid-cols-1 gap-2" options={THEMES} value={settings.theme} onChange={(v) => update("theme", v)} disabled={!loaded} />
          </div>
        </div>
        <Choice inline id="look-corner" label="Corners" name="carousel-corner" options={CORNERS} value={settings.corner} onChange={(v) => update("corner", v)} disabled={!loaded} />
        <Choice inline id="look-card" label="Card style" name="carousel-card" options={CARDS} value={settings.card} onChange={(v) => update("card", v)} disabled={!loaded} />
        <Choice inline id="look-padding" label="Padding" name="carousel-padding" options={PADDINGS} value={settings.padding} onChange={(v) => update("padding", v)} disabled={!loaded} />
      </div>

      <div className="divide-y divide-border border-y border-border">
        <Disclosure
          flush
          className={ROW}
          defaultOpen={startOpen.colours}
          summary="Colour overrides"
          meta={
            colours.bad ? (
              <Badge tone="danger" icon="circle-alert">
                {colours.text}
              </Badge>
            ) : (
              <span className={META}>{colours.text}</span>
            )
          }
        >
          <div className={BODY}>
            <ColorOverrides colors={p.colors} onChange={p.onColors} palette={p.palette} basePalette={p.basePalette} />
          </div>
        </Disclosure>

        <Disclosure flush className={ROW} summary="Logo" meta={loaded ? <span className={META}>{logoSummary(settings.logoOn, p.logo.logo)}</span> : <Skeleton className="h-4 w-20" />}>
          <div className={BODY}>
            <LogoSection
              logo={p.logo.logo}
              on={settings.logoOn}
              loaded={loaded}
              logoError={p.logo.logoError}
              uploading={p.uploading}
              disabled={p.isBusy}
              onToggle={() => update("logoOn", !settings.logoOn)}
              onUpload={p.logo.uploadLogo}
            />
          </div>
        </Disclosure>

        <Disclosure flush className={ROW} summary="Icons" meta={<span className={META}>{settings.icons ? "On" : "Off"}</span>}>
          <div className={BODY}>
            <IconSection icons={p.icons} on={settings.icons} disabled={!loaded} onToggle={() => update("icons", !settings.icons)} />
          </div>
        </Disclosure>

        <Disclosure
          flush
          className={ROW}
          defaultOpen={startOpen.render}
          summary="Rendering"
          meta={
            gate === "on" ? (
              <span className={META}>On</span>
            ) : (
              <Badge tone="warning" icon="triangle-alert">
                {gate === "off" ? "Off" : "Not saved"}
              </Badge>
            )
          }
        >
          <div className={BODY}>
            <Switch id="sw-render" on={settings.render} label="Carousel rendering" help={GATE_HELP[gate]} disabled={!loaded} onToggle={() => update("render", !settings.render)} />
          </div>
        </Disclosure>
      </div>

      <div>
        <div className="flex flex-col gap-3 @xs:flex-row @xs:flex-wrap @xs:items-center @xs:justify-between">
          <Button type="button" variant="secondary" icon="save" loading={p.saving} disabled={p.isBusy || !loaded} onClick={p.onSave}>
            {p.saving ? "Saving…" : "Save as defaults"}
          </Button>
          <Button type="button" variant="primary" onClick={p.onContinue}>
            Continue to slides
            <Icon name="arrow-right" size={16} />
          </Button>
        </div>
        {p.error}
      </div>
    </Panel>
  );
}
