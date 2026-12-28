"use client";

import { useState } from "react";
import { apiJson } from "@/lib/client/api";
import type { Channel } from "@/lib/schemas/enums";
import { badColorFields, clampIndex, colorOverrides, EMPTY_COLORS, sampleSlides, type CarouselSettings, type ColorInputs, type PreviewSlide } from "./options";
import { errText, type FlowAction } from "./use-carousel-settings";

type DeckInit = { initialTopic: string; initialAngle: string };

export function useDeck({ run, setError }: FlowAction, settings: CarouselSettings, { initialTopic, initialAngle }: DeckInit, onReset: () => void) {
  const [date, setDate] = useState("");
  const [topic, setTopic] = useState(initialTopic);
  const [angle, setAngle] = useState(initialAngle);
  const [channel, setChannel] = useState<Channel>("linkedin");
  const [colors, setColors] = useState<ColorInputs>(EMPTY_COLORS);
  const [slides, setSlides] = useState<PreviewSlide[]>([]);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [deckPath, setDeckPath] = useState("");
  const [skipped, setSkipped] = useState(false);

  const badColors = badColorFields(colors);

  async function makeSlides() {
    if (badColors.length > 0) return;
    await run("deck", async () => {
      setSlides([]);
      setActiveSlideIdx(0);
      setDeckPath("");
      setSkipped(false);
      onReset();
      const { theme, corner, card, padding, icons, logoOn } = settings;
      const body = { date, topic, angle, channel, theme, styling: { corner, card, padding }, iconsOn: icons, logoOn, colors: colorOverrides(colors) };
      const r = await apiJson("POST /api/deck", { body });
      if (!r.ok) return setError(errText(r.data));
      const d = r.data;
      if (d.skipped === true) return setSkipped(true);
      if ("error" in d && typeof d.error === "string") {
        const errs = Array.isArray(d.errors) ? d.errors.join(" ") : "";
        return setError(`${d.error} ${errs}`.trim());
      }
      if (!("deck" in d)) return;
      setSlides(d.deck.slides);
      setActiveSlideIdx(0);
      setDeckPath(String(d.path ?? ""));
    });
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    void makeSlides();
  }

  const isSample = slides.length === 0;
  const displaySlides = isSample ? sampleSlides(angle, topic, channel) : slides;
  const safeSlideIdx = clampIndex(activeSlideIdx, displaySlides.length);

  return {
    date,
    setDate,
    topic,
    setTopic,
    angle,
    setAngle,
    channel,
    setChannel,
    colors,
    setColors,
    badColors,
    slides,
    deckPath,
    skipped,
    makeSlides,
    submit,
    isSample,
    displaySlides,
    safeSlideIdx,
    setActiveSlideIdx,
  };
}

export type DeckState = ReturnType<typeof useDeck>;
