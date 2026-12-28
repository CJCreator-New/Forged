import type { Dispatch, SetStateAction } from "react";
import { Badge, IconButton, cx } from "@/components/ui";
import type { Colors as Palette } from "@/lib/deck/themes";
import type { Channel } from "@/lib/schemas/enums";
import { CARDS, CHANNELS, CORNERS, PADDINGS, THEMES, labelOf, type CarouselSettings, type PreviewSlide } from "./options";
import { cardStyle, paddingClass, radiusClass } from "./preview-style";
import { SLIDE_SIZE, STAGE_WELL } from "./section";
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
  className?: string;
};

const CHIP = "rounded-xs border px-[2.2cqw] py-[0.8cqw] text-[4.2cqw]/[1.3] font-semibold tracking-wide uppercase";

export function SlidePreview({ settings, palette: pc, logo, channel, slides, index, isSample, onSelect, className }: Props) {
  const { theme, corner, card, padding, logoOn } = settings;
  const slide = slides[index];
  const lastIdx = slides.length - 1;
  const look = [
    ["Theme", labelOf(THEMES, theme)],
    ["Corners", labelOf(CORNERS, corner)],
    ["Card", labelOf(CARDS, card)],
    ["Padding", labelOf(PADDINGS, padding)],
  ] as const;

  return (
    <aside aria-label="Live 4:5 slide preview" className={cx("grid min-w-0 grid-cols-1 gap-3", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-foreground">Live preview</h2>
        <Badge tone={isSample ? "neutral" : "success"} icon={isSample ? "eye" : "circle-check"}>
          {isSample ? "Sample preview" : "Generated deck"}
        </Badge>
      </div>

      <div className={STAGE_WELL}>
        <div className={cx("@container ring-1 ring-border", SLIDE_SIZE, radiusClass(corner))}>
          <div className={cx("flex aspect-4/5 flex-col justify-between overflow-hidden", radiusClass(corner), paddingClass(padding))} style={cardStyle(card, pc)}>
            <div className="flex items-center justify-between gap-2">
              <span className={CHIP} style={{ borderColor: pc.accent, color: pc.accent }}>
                {slide.type}
              </span>
              <div className="flex items-center gap-2">
                {logoOn && (
                  <span className={CHIP} style={{ borderColor: `${pc.muted}55`, color: pc.muted }}>
                    {logo.present && logo.kind ? `${logo.kind.toUpperCase()} Logo` : "Logo"}
                  </span>
                )}
                <span className="font-mono text-[4.6cqw]/[1.3] tabular-nums" style={{ color: pc.muted }}>
                  {index + 1}/{slides.length}
                </span>
              </div>
            </div>

            <div className="my-auto min-w-0 py-[3cqw]">
              <div className="mb-[4.5cqw] h-[1.5cqw] w-[15cqw] rounded-full" style={{ backgroundColor: pc.accent }} />
              <h3 title={slide.title} className="line-clamp-4 text-[7cqw]/[1.3] font-bold tracking-tight wrap-break-word">{slide.title}</h3>
              {slide.body && (
                <p title={slide.body} className="mt-[3cqw] line-clamp-4 text-[4.9cqw]/[1.45] whitespace-pre-line wrap-break-word" style={{ color: pc.muted }}>
                  {slide.body}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 border-t pt-[4cqw] text-[4.6cqw]/[1.3]" style={{ borderColor: `${pc.muted}33`, color: pc.muted }}>
              <span>{labelOf(CHANNELS, channel)}</span>
              <div className="flex items-center gap-1" aria-hidden="true">
                {slides.map((_, idx) => (
                  <span
                    key={idx}
                    className={cx("h-[2.2cqw] rounded-full", idx === index ? "w-[5cqw]" : "w-[2.2cqw]")}
                    style={{ backgroundColor: idx === index ? pc.accent : `${pc.muted}55` }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <IconButton label="Previous slide" icon="chevron-left" variant="secondary" disabled={index === 0} onClick={() => onSelect((i) => Math.max(0, i - 1))} />
        <p className="text-sm text-muted tabular-nums">
          Slide {index + 1} of {slides.length}
        </p>
        <IconButton label="Next slide" icon="chevron-right" variant="secondary" disabled={index >= lastIdx} onClick={() => onSelect((i) => Math.min(lastIdx, i + 1))} />
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-border pt-3">
        {look.map(([term, value]) => (
          <div key={term} className="grid min-w-0 content-start gap-0.5">
            <dt className="text-overline text-subtle uppercase">{term}</dt>
            <dd className="text-meta font-medium text-foreground">{value}</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}
