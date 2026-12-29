"use client";

import { useState } from "react";
import { apiJson } from "@/lib/client/api";
import type { Deck } from "@/lib/deck/schema";
import type { Channel } from "@/lib/schemas/enums";
import {
  applyDeckResponse,
  badColorFields,
  clampIndex,
  colorOverrides,
  EMPTY_COLORS,
  sampleSlides,
  type CarouselSettings,
  type ColorInputs,
  type SavedDeckState,
} from "./options";
import { errText, type FlowAction } from "./use-carousel-settings";

type DeckInit = { initialTopic: string; initialAngle: string };

const INITIAL_SAVED: SavedDeckState = { deck: null, path: "", activeSlideIdx: 0, skipped: false };

export function useDeck({ run, setError }: FlowAction, settings: CarouselSettings, { initialTopic, initialAngle }: DeckInit, onReset: () => void) {
  const [date, setDate] = useState("");
  const [topic, setTopic] = useState(initialTopic);
  const [angle, setAngle] = useState(initialAngle);
  const [channel, setChannel] = useState<Channel>("linkedin");
  const [colors, setColors] = useState<ColorInputs>(EMPTY_COLORS);
  const [saved, setSaved] = useState<SavedDeckState>(INITIAL_SAVED);

  const badColors = badColorFields(colors);

  async function makeSlides() {
    if (badColors.length > 0) return;
    await run("deck", async () => {
      const { theme, corner, card, padding, icons, logoOn } = settings;
      const body = { date, topic, angle, channel, theme, styling: { corner, card, padding }, iconsOn: icons, logoOn, colors: colorOverrides(colors) };
      const r = await apiJson("POST /api/deck", { body });
      const { next, error, replaced } = applyDeckResponse(saved, r, errText);
      if (replaced) onReset();
      setSaved(next);
      if (error) setError(error);
    });
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    void makeSlides();
  }

  function setActiveSlideIdx(value: number | ((prev: number) => number)) {
    setSaved((prev) => {
      const nextIdx = typeof value === "function" ? value(prev.activeSlideIdx) : value;
      return nextIdx === prev.activeSlideIdx ? prev : { ...prev, activeSlideIdx: nextIdx };
    });
  }

  const savedDeck: Deck | null = saved.deck;
  const slides = savedDeck ? savedDeck.slides : [];
  const isSample = savedDeck === null;
  const displaySlides = isSample ? sampleSlides(angle, topic, channel) : slides;
  const safeSlideIdx = clampIndex(saved.activeSlideIdx, displaySlides.length);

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
    savedDeck,
    slides,
    deckPath: saved.path,
    skipped: saved.skipped,
    makeSlides,
    submit,
    isSample,
    displaySlides,
    safeSlideIdx,
    setActiveSlideIdx,
  };
}

export type DeckState = ReturnType<typeof useDeck>;
