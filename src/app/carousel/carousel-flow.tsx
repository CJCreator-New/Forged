"use client";

import { useState } from "react";
import { Alert } from "@/components/ui";
import { todayLocal } from "@/lib/client/api";
import { useAction, useMountLoad } from "@/lib/client/use-action";
import { IconSection, LogoSection } from "./asset-sections";
import { DeckSection } from "./deck-section";
import { basePaletteOf, DATE_RE, previewPalette, type FeatureRow } from "./options";
import { RenderSection } from "./render-section";
import { SettingsSection } from "./settings-section";
import { SlidePreview } from "./slide-preview";
import { useCarouselSettings, type FlowKey } from "./use-carousel-settings";
import { useDeck } from "./use-deck";
import { useDeckOutput } from "./use-deck-output";
import { useIconSearch } from "./use-icon-search";
import { useLogo } from "./use-logo";

type CarouselFlowProps = { initialDate?: string; initialTopic?: string; initialAngle?: string; initialFormat?: string; initialFeatures: FeatureRow[] | null };

export default function CarouselFlow({ initialDate = "", initialTopic = "", initialAngle = "", initialFormat = "", initialFeatures }: CarouselFlowProps) {
  const [loaded, setLoaded] = useState(false);
  const action = useAction<FlowKey>();
  const { busy, error } = action;
  const isBusy = busy !== "";

  const { settings, update, saveMsg, showLoadError, save } = useCarouselSettings(action, initialFeatures);
  const output = useDeckOutput(action);
  const deck = useDeck(action, settings, { initialTopic, initialAngle }, output.reset);
  const icons = useIconSearch();
  const { logo, logoMsg, loadLogo, uploadLogo } = useLogo(action);

  useMountLoad(async () => {
    showLoadError();
    deck.setDate(DATE_RE.test(initialDate) ? initialDate : todayLocal());
    await loadLogo();
    setLoaded(true);
  }, [initialDate]);

  const basePalette = basePaletteOf(settings.theme);
  const palette = previewPalette(settings.theme, deck.colors);

  return (
    <div className="mt-6 flex flex-col gap-6">
      {(initialFormat === "carousel" || initialTopic !== "" || initialAngle !== "") && (
        <Alert mode="bare" role="status" tone="accent" pad="px-4 py-3">
          Prefilled from your selected carousel angle.
        </Alert>
      )}
      <Alert mode="live" pad="px-4 py-3">
        {error}
      </Alert>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <div className="flex flex-col gap-6 lg:col-span-7">
          <SettingsSection settings={settings} update={update} loaded={loaded} isBusy={isBusy} saving={busy === "save"} saveMsg={saveMsg} onSave={save} />
          <DeckSection deck={deck} loaded={loaded} isBusy={isBusy} making={busy === "deck"} palette={palette} basePalette={basePalette} />
          <RenderSection
            output={output}
            loaded={loaded}
            isBusy={isBusy}
            busy={busy}
            hasDate={deck.date !== ""}
            onRender={() => output.renderImages(deck.date, deck.channel)}
            onExport={() => output.exportDeckFiles(deck.date, deck.channel)}
          />
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <IconSection icons={icons} />
            <LogoSection logo={logo} logoMsg={logoMsg} disabled={isBusy} onUpload={uploadLogo} />
          </div>
        </div>

        <SlidePreview
          settings={settings}
          palette={palette}
          logo={logo}
          channel={deck.channel}
          slides={deck.displaySlides}
          index={deck.safeSlideIdx}
          isSample={deck.isSample}
          onSelect={deck.setActiveSlideIdx}
        />
      </div>
    </div>
  );
}
