"use client";

import { useEffect, useRef, type ReactNode, type Ref } from "react";
import { Alert, Badge, Button, Card, EmptyState, Field, Icon, Skeleton, Spinner, TextInput, cls, cx } from "@/components/ui";
import { CHANNELS, bodyLine, plural, type RenderGate } from "./options";
import { GateNote } from "./gate-note";
import { Choice, Panel } from "./section";
import type { DeckState } from "./use-deck";

type Props = {
  headingRef: Ref<HTMLHeadingElement>;
  deck: DeckState;
  loaded: boolean;
  isBusy: boolean;
  making: boolean;
  prefilled: boolean;
  gate: RenderGate;
  error: ReactNode;
  onTurnOn: () => void;
  onSave: () => void;
  onFixColors: () => void;
  onContinue: () => void;
};

const ROW = "grid w-full grid-cols-[1.75rem_minmax(0,1fr)_1rem] gap-x-2 px-4 py-3 text-left -outline-offset-2 @max-3xs:grid-cols-1 @max-3xs:px-3";

function DeckCard({ deck, making, onContinue }: Pick<Props, "deck" | "making" | "onContinue">) {
  const { slides, safeSlideIdx } = deck;
  const heading = useRef<HTMLHeadingElement>(null);
  const seen = useRef(slides);
  useEffect(() => {
    if (seen.current !== slides && slides.length > 0) heading.current?.focus();
    seen.current = slides;
  }, [slides]);

  if (making) {
    return (
      <Card as="section" role="status" aria-label="Making the slides" className="grid grid-cols-1 gap-4" pad="p-4 sm:p-6">
        <p className="flex items-center gap-2 text-sm text-muted">
          <Spinner />
          Writing the slides. This can take a minute.
        </p>
        <div className="divide-y divide-border rounded-lg border border-border">
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i} className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-2 px-4 py-3">
              <Skeleton className="mt-1 h-4 w-4" />
              <div className="grid gap-2">
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      </Card>
    );
  }

  if (slides.length === 0) {
    return (
      <EmptyState icon="gallery-horizontal-end" title="No slides yet">
        Add a topic and an angle, then make the slides. Until then the preview shows sample slides in your chosen look.
      </EmptyState>
    );
  }

  return (
    <Card as="section" aria-labelledby="deck-title" className="grid grid-cols-1 gap-4" pad="p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="deck-title" ref={heading} tabIndex={-1} className="w-fit text-base font-semibold text-foreground">
          Your deck
        </h3>
        <Badge tone="success" icon="circle-check">
          {plural(slides.length, "slide", "slides")} ready
        </Badge>
      </div>
      <div className="grid gap-0.5">
        <p className="text-meta text-subtle">Saved on this computer</p>
        <p className={cx(cls.path, "break-all")}>content/{deck.deckPath}</p>
      </div>
      <ol aria-label="Slides in this deck" className="divide-y divide-border overflow-hidden rounded-lg border border-border">
        {slides.map((s, i) => {
          const active = i === safeSlideIdx;
          return (
            <li key={i}>
              <button
                type="button"
                aria-label={`Slide ${i + 1}, ${s.type}: ${s.title}`}
                aria-current={active ? "true" : undefined}
                onClick={() => deck.setActiveSlideIdx(i)}
                className={cx(ROW, active ? "bg-accent-soft" : "hover:bg-sunken")}
              >
                <span className={cx("pt-0.5 text-sm font-semibold tabular-nums", active ? "text-accent-text" : "text-subtle")}>{i + 1}</span>
                <span className="grid min-w-0 gap-0.5">
                  <span className="text-base font-medium text-foreground wrap-break-word">{s.title}</span>
                  <span title={s.body ? `${s.type} · ${bodyLine(s.body)}` : undefined} className="line-clamp-2 text-sm @max-3xs:line-clamp-none text-muted wrap-break-word">
                    <span className="text-overline text-subtle uppercase">{s.type}</span>
                    {s.body && ` · ${bodyLine(s.body)}`}
                  </span>
                </span>
                <span className="pt-1 text-accent-text">{active && <Icon name="eye" size={16} />}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-1.5 text-meta text-subtle">
          <Icon name="eye" size={16} />
          Marks the slide in the preview. Pick another to see it.
        </p>
        <Button type="button" variant="primary" onClick={onContinue}>
          Continue to render
          <Icon name="arrow-right" size={16} />
        </Button>
      </div>
    </Card>
  );
}

export function SlidesPanel({ headingRef, deck, loaded, isBusy, making, prefilled, gate, error, onTurnOn, onSave, onFixColors, onContinue }: Props) {
  const hasDeck = deck.slides.length > 0;
  const badColors = deck.badColors.length > 0;
  const ready = loaded && !isBusy && deck.topic.trim() !== "" && deck.angle.trim() !== "" && !badColors;
  return (
    <>
      <Panel id="stage-slides" title="Make the slides" description="One angle becomes a deck of 7 to 10 slides, saved on this computer." headingRef={headingRef}>
        {prefilled && (
          <Alert mode="bare" role="status" tone="accent">
            Prefilled from your selected carousel angle.
          </Alert>
        )}
        <form onSubmit={deck.submit} className="grid grid-cols-1 gap-4">
          <Field id="c-topic" label="Topic">
            <TextInput value={deck.topic} maxLength={300} placeholder="e.g. Shipping AI workflows locally" onChange={(e) => deck.setTopic(e.target.value)} />
          </Field>
          <Field id="c-angle" label="Angle title">
            <TextInput value={deck.angle} maxLength={300} placeholder="e.g. 5 lessons from building without cloud lock-in" onChange={(e) => deck.setAngle(e.target.value)} />
          </Field>
          <div className="grid grid-cols-1 gap-4 @md:grid-cols-[minmax(0,11rem)_minmax(0,1fr)]">
            <Field id="c-date" label="Date">
              <TextInput type="date" value={deck.date} disabled={!loaded} onChange={(e) => deck.setDate(e.target.value)} />
            </Field>
            <Choice id="c-channel" label="Channel" name="carousel-channel" options={CHANNELS} value={deck.channel} onChange={deck.setChannel} />
          </div>
          {badColors && (
            <Alert mode="bare" role="note" tone="danger">
              <span className="flex flex-col items-start gap-2">
                <span className="min-w-0">A colour override is not a hex value, so the slides cannot be made yet.</span>
                <Button type="button" variant="secondary" size="sm" onClick={onFixColors}>
                  Fix colour overrides
                </Button>
              </span>
            </Alert>
          )}
          <GateNote gate={gate} makes="slides" disabled={isBusy || !loaded} onTurnOn={onTurnOn} onSave={onSave} />
          <div>
            <Button type="submit" variant={hasDeck ? "secondary" : "primary"} icon="wand-sparkles" loading={making} disabled={!ready}>
              {making ? "Making slides…" : "Make the slides"}
            </Button>
            <Alert mode="live" role="status" tone="warning" className="not-empty:mt-3">
              {deck.skipped && "Rendering is off, so no slides were made. Turn it on, then make the slides again."}
            </Alert>
            {error}
          </div>
        </form>
      </Panel>
      <DeckCard deck={deck} making={making} onContinue={onContinue} />
    </>
  );
}
