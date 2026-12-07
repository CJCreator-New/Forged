import { Button, Field, StatusText, TextInput, focusRingOffset as focusRing } from "@/components/ui";
import type { Colors as Palette } from "@/lib/deck/themes";
import { CHANNELS } from "./options";
import { ColorOverrides } from "./color-overrides";
import { Radios, Section } from "./section";
import type { DeckState } from "./use-deck";

type Props = { deck: DeckState; loaded: boolean; isBusy: boolean; making: boolean; palette: Palette; basePalette: Palette };

const textField = (id: string, label: string, value: string, set: (v: string) => void, placeholder: string) => (
  <Field id={id} label={label} look="block-mb">
    <TextInput look="offset" id={id} value={value} maxLength={300} onChange={(e) => set(e.target.value)} placeholder={placeholder} />
  </Field>
);

export function DeckSection({ deck, loaded, isBusy, making, palette, basePalette }: Props) {
  const { slides, safeSlideIdx } = deck;
  return (
    <Section id="dk" title="2. Make the slides">
      <form onSubmit={deck.makeSlides} className="mt-4 flex flex-col gap-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <Field id="c-date" label="Date" look="block-mb">
              <TextInput look="offset" id="c-date" type="date" value={deck.date} disabled={!loaded} onChange={(e) => deck.setDate(e.target.value)} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            {textField("c-topic", "Topic", deck.topic, deck.setTopic, "e.g. Shipping AI workflows locally")}
          </div>
        </div>
        <div>{textField("c-angle", "Angle title", deck.angle, deck.setAngle, "e.g. 5 lessons from building without cloud lock-in")}</div>
        <Radios legend="Channel" name="channel" options={CHANNELS} value={deck.channel} onChange={deck.setChannel} />
        <ColorOverrides colors={deck.colors} onChange={deck.setColors} palette={palette} basePalette={basePalette} />
        <div className="pt-1">
          <Button type="submit" variant="primary-offset" disabled={isBusy || !loaded || !deck.topic.trim() || !deck.angle.trim() || deck.badColors.length > 0}>
            {making ? "Making slides..." : "Make the slides"}
          </Button>
        </div>
      </form>

      <StatusText className="mt-3">{deck.deckNote}</StatusText>

      {slides.length > 0 && (
        <div className="mt-4 border-t border-border pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted">
              Saved on this computer: <span className="font-mono text-foreground">content/{deck.deckPath}</span>
            </p>
            <span className="text-xs text-success-text">{slides.length} slides ready</span>
          </div>
          <ol className="mt-3 flex flex-col gap-2.5">
            {slides.map((s, i) => (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => deck.setActiveSlideIdx(i)}
                  className={`w-full rounded-lg border p-3 text-left transition-colors ${focusRing} ${
                    i === safeSlideIdx ? "border-accent bg-accent-soft" : "border-border-strong bg-background hover:border-accent/60"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium uppercase tracking-wider text-muted">
                      Slide {i + 1} ({s.type})
                    </p>
                    {i === safeSlideIdx && (
                      <span className="rounded bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent-text">Previewing</span>
                    )}
                  </div>
                  <p className="mt-1 font-medium text-foreground">{s.title}</p>
                  {s.body && <p className="mt-1 whitespace-pre-line text-sm text-muted">{s.body}</p>}
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
    </Section>
  );
}
