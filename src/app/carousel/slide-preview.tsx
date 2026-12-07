import type { Dispatch, SetStateAction } from "react";
import { Button, Card } from "@/components/ui";
import type { Colors as Palette } from "@/lib/deck/themes";
import type { Channel } from "@/lib/schemas/enums";
import type { CarouselSettings, PreviewSlide } from "./options";
import { cardStyle, paddingClass, radiusClass } from "./preview-style";
import type { LogoInfo } from "./use-logo";

type Props = {
  settings: CarouselSettings;
  palette: Palette;
  logo: LogoInfo;
  channel: Channel;
  slides: PreviewSlide[];
  index: number;
  isSample: boolean;
  onSelect: Dispatch<SetStateAction<number>>;
};

export function SlidePreview({ settings, palette: pc, logo, channel, slides, index, isSample, onSelect }: Props) {
  const { theme, corner, card, padding, logoOn } = settings;
  const currentSlide = slides[index];
  const lastIdx = slides.length - 1;
  const navBtn = (label: string, step: (i: number) => number, disabled: boolean) =>
    ({ type: "button", variant: "secondary-38-offset", "aria-label": label, onClick: () => onSelect(step), disabled }) as const;

  return (
    <aside aria-label="Live 4:5 slide preview" className="lg:sticky lg:top-6 lg:col-span-5">
      <Card pad="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-foreground">Live 4:5 Slide Preview</h2>
            <p className="text-xs text-muted">Updates in real time from your theme &amp; styling controls</p>
          </div>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
              isSample ? "border-border bg-background text-muted" : "border-success-border bg-success-bg text-success-text"
            }`}
          >
            {isSample ? "Sample preview" : "Generated deck"}
          </span>
        </div>

        <div className="mt-4 flex items-center justify-center rounded-xl border border-border bg-background p-4 sm:p-6">
          <div
            className={`flex aspect-[4/5] w-full max-w-[340px] flex-col justify-between transition-all duration-200 ${radiusClass(corner)} ${paddingClass(padding)}`}
            style={cardStyle(card, pc)}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="rounded border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider" style={{ borderColor: pc.accent, color: pc.accent }}>
                {currentSlide.type}
              </span>
              <div className="flex items-center gap-2">
                {logoOn && (
                  <span className="rounded border px-1.5 py-0.5 text-[10px] font-medium uppercase" style={{ borderColor: `${pc.muted}55`, color: pc.muted }}>
                    {logo.present && logo.kind ? `${String(logo.kind).toUpperCase()} Logo` : "Logo"}
                  </span>
                )}
                <span className="font-mono text-[11px]" style={{ color: pc.muted }}>
                  {index + 1}/{slides.length}
                </span>
              </div>
            </div>

            <div className="my-auto py-3">
              <div className="mb-3 h-1 w-10 rounded-full" style={{ backgroundColor: pc.accent }} />
              <h3 className="text-lg font-bold leading-snug tracking-tight sm:text-xl">{currentSlide.title}</h3>
              {currentSlide.body && (
                <p className="mt-3 whitespace-pre-line text-xs leading-relaxed sm:text-sm" style={{ color: pc.muted }}>
                  {currentSlide.body}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between border-t pt-3 text-[11px]" style={{ borderColor: `${pc.muted}33`, color: pc.muted }}>
              <span className="capitalize">{channel}</span>
              <div className="flex items-center gap-1" aria-hidden="true">
                {slides.map((_, idx) => (
                  <span
                    key={idx}
                    className="h-1.5 rounded-full transition-all"
                    style={{
                      width: idx === index ? "14px" : "6px",
                      backgroundColor: idx === index ? pc.accent : `${pc.muted}55`,
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2">
          <Button {...navBtn("Previous slide", (i) => Math.max(0, i - 1), index === 0)}>Prev slide</Button>
          <span className="font-mono text-xs text-muted">
            Slide {index + 1} of {slides.length}
          </span>
          <Button {...navBtn("Next slide", (i) => Math.min(lastIdx, i + 1), index >= lastIdx)}>Next slide</Button>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-2 border-t border-border pt-4 text-xs sm:grid-cols-4">
          {Object.entries({ Theme: theme, Corners: corner, Card: card, Padding: padding }).map(([term, val]) => (
            <div key={term} className="rounded-md bg-background px-2.5 py-2">
              <dt className="text-xs uppercase tracking-wider text-muted">{term}</dt>
              <dd className="mt-0.5 truncate font-medium text-foreground">{val}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </aside>
  );
}
