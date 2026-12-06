import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { Deck } from "../deck";
import { resolveIconSvgs } from "../icons";
import { buildDeckHtml, buildSlideHtml, type HtmlOptions, type LogoRenderOptions } from "./html";
import { sampleDeck } from "./fixtures";

const logo: LogoRenderOptions = {
  dataUrl: "data:image/png;base64,AAAA",
  aspect: 2,
  corner: "bottom-left",
  size: "medium",
  opacity: 0.8,
  allSlides: false,
};

const THEMES: Deck["theme"][] = ["clean-light", "dark-tech", "warm-paper"];
const CHANNELS = ["linkedin", "instagram"] as const;

const sha = (text: string) => createHash("sha256").update(text).digest("hex");

function cases(): [string, Deck, LogoRenderOptions | null][] {
  const out: [string, Deck, LogoRenderOptions | null][] = [];
  for (const theme of THEMES) {
    for (const channel of CHANNELS) {
      for (const iconsOn of [false, true]) {
        for (const withLogo of [false, true]) {
          const deck: Deck = { ...sampleDeck(channel, theme), icons_on: iconsOn, logo_on: withLogo };
          deck.slides[4] = { ...deck.slides[4], icon: "constructor" };
          deck.slides[5] = { ...deck.slides[5], icon: "not-a-real-icon" };
          out.push([`${theme} ${channel} icons=${iconsOn} logo=${withLogo}`, deck, withLogo ? logo : null]);
        }
      }
    }
  }
  return out;
}

describe("slide and deck HTML stay byte-identical", () => {
  it.each(cases())("%s", (_name, deck, logoOptions) => {
    const options: HtmlOptions = {
      logo: logoOptions,
      icons: resolveIconSvgs(deck.icons_on ? deck.slides.map((s) => s.icon) : []),
    };
    const hashes = {
      slides: deck.slides.map((_s, i) => sha(buildSlideHtml(deck, i, options))),
      deck: sha(buildDeckHtml(deck, options)),
    };
    expect(hashes).toMatchSnapshot();
  });
});
