"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Button, Stepper, type Step } from "@/components/ui";
import { todayLocal } from "@/lib/client/api";
import { useAction, useMountLoad, type RunOptions } from "@/lib/client/use-action";
import { SlidesPanel } from "./deck-section";
import { basePaletteOf, DATE_RE, initialStage, isPrefilled, previewPalette, previewState, STAGE_LABELS, STAGES, stageStates, type FeatureRow, type Stage } from "./options";
import { RenderPanel } from "./render-section";
import { ErrorWithRetry, PREVIEW_STICKY, Workbench } from "./section";
import { LookPanel } from "./settings-section";
import { SlidePreview } from "./slide-preview";
import { useCarouselSettings, type FlowKey } from "./use-carousel-settings";
import { useDeck } from "./use-deck";
import { useDeckOutput } from "./use-deck-output";
import { useIconSearch } from "./use-icon-search";
import { useLogo } from "./use-logo";

type CarouselFlowProps = { initialDate?: string; initialTopic?: string; initialAngle?: string; initialFormat?: string; initialFeatures: FeatureRow[] | null };

const RETRY_LABEL: Record<FlowKey, string> = { save: "Retry save", deck: "Retry slides", render: "Retry render", export: "Retry export", logo: "" };

export default function CarouselFlow({ initialDate = "", initialTopic = "", initialAngle = "", initialFormat = "", initialFeatures }: CarouselFlowProps) {
  const prefilled = isPrefilled(initialTopic, initialAngle, initialFormat);
  const [loaded, setLoaded] = useState(false);
  const [stage, setStage] = useState<Stage>(() => initialStage(prefilled));
  const [lastKey, setLastKey] = useState<FlowKey | "">("");
  const { busy, error, setError, run: runAction } = useAction<FlowKey>();
  const isBusy = busy !== "";

  const run = useCallback(
    <T,>(key: FlowKey, fn: () => Promise<T>, opts?: RunOptions) => {
      if (key !== "logo") setLastKey(key);
      return runAction(key, fn, opts);
    },
    [runAction],
  );
  const action = useMemo(() => ({ run, setError }), [run, setError]);

  const { settings, update, save, turnOnRender, gate, loadError } = useCarouselSettings(action, initialFeatures);
  const output = useDeckOutput(action);
  const deck = useDeck(action, settings, { initialTopic, initialAngle }, output.reset);
  const icons = useIconSearch();
  const logo = useLogo(action);

  useMountLoad(async () => {
    deck.setDate(DATE_RE.test(initialDate) ? initialDate : todayLocal());
    await logo.loadLogo();
    setLoaded(true);
  }, [initialDate]);

  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    heading.current?.focus();
  }, [stage]);

  function goTo(next: Stage) {
    if (next === stage) return;
    moved.current = true;
    setError("");
    setStage(next);
  }

  const renderNow = () => output.renderImages(deck.date, deck.channel);
  const exportNow = () => output.exportDeckFiles(deck.date, deck.channel);
  const retry = lastKey === "save" ? save : lastKey === "deck" ? deck.makeSlides : lastKey === "render" ? renderNow : undefined;

  const states = stageStates(stage, deck.slides.length, output.files.length);
  const steps: Step[] = STAGES.map((id) => ({ id, label: STAGE_LABELS[id], state: states[id], onSelect: () => goTo(id) }));
  const basePalette = basePaletteOf(settings.theme);
  const palette = previewPalette(settings.theme, deck.colors);
  const preview = previewState(deck.savedDeck, settings, palette, deck.channel, deck.angle, deck.topic);

  const errorSlot = (
    <Alert mode="live" className="not-empty:mt-3">
      {error && <ErrorWithRetry message={error} label={lastKey ? RETRY_LABEL[lastKey] : ""} disabled={isBusy} onRetry={retry} />}
    </Alert>
  );

  return (
    <Workbench>
      <SlidePreview
        className={PREVIEW_STICKY}
        settings={preview.settings}
        palette={preview.palette}
        logo={logo.logo}
        channel={preview.channel}
        slides={preview.slides}
        index={deck.safeSlideIdx}
        isSample={preview.isSample}
        onSelect={deck.setActiveSlideIdx}
      />

      <div role="group" aria-label="Carousel controls" aria-busy={!loaded} className="grid min-w-0 grid-cols-1 gap-4">
        <Stepper label="Carousel stages" steps={steps} />

        {loadError && (
          <Alert mode="bare">
            <span className="flex flex-col items-start gap-2">
              <span className="min-w-0">{loadError} The built-in defaults are shown. Reload the page to try again.</span>
              <Button type="button" variant="secondary" size="sm" icon="refresh-cw" onClick={() => window.location.reload()}>
                Reload page
              </Button>
            </span>
          </Alert>
        )}

        {stage === "look" && (
          <LookPanel
            headingRef={heading}
            settings={settings}
            update={update}
            gate={gate}
            colors={deck.colors}
            onColors={deck.setColors}
            palette={palette}
            basePalette={basePalette}
            logo={logo}
            icons={icons}
            loaded={loaded}
            isBusy={isBusy}
            saving={busy === "save"}
            uploading={busy === "logo"}
            error={errorSlot}
            onSave={save}
            onContinue={() => goTo("slides")}
          />
        )}

        {stage === "slides" && (
          <SlidesPanel
            headingRef={heading}
            deck={deck}
            loaded={loaded}
            isBusy={isBusy}
            making={busy === "deck"}
            prefilled={prefilled}
            gate={gate}
            error={errorSlot}
            onTurnOn={turnOnRender}
            onSave={save}
            onFixColors={() => goTo("look")}
            onContinue={() => goTo("render")}
          />
        )}

        {stage === "render" && (
          <RenderPanel
            headingRef={heading}
            output={output}
            loaded={loaded}
            isBusy={isBusy}
            busy={busy}
            date={deck.date}
            channel={deck.channel}
            slideCount={deck.slides.length}
            gate={gate}
            error={errorSlot}
            onTurnOn={turnOnRender}
            onSave={save}
            onRender={renderNow}
            onExport={exportNow}
          />
        )}
      </div>
    </Workbench>
  );
}
