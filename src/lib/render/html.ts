import fs from "node:fs";
import path from "node:path";
import {
  resolveColors,
  styleTokens,
  type Deck,
  type Slide,
} from "../deck";
import { getIconSvg } from "../icons";
import { logoOpacity, logoSlots, placeLogo, type LogoCorner, type LogoSize } from "../assets/logo";

export interface LogoRenderOptions {
  dataUrl: string;
  aspect: number;
  corner: LogoCorner;
  size: LogoSize;
  opacity?: number;
  allSlides: boolean;
}

export interface HtmlOptions {
  logo?: LogoRenderOptions | null;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

let cachedTemplate: string | null = null;
function loadTemplate(): string {
  if (cachedTemplate === null) {
    cachedTemplate = fs.readFileSync(path.resolve(process.cwd(), "templates/slide.html"), "utf8");
  }
  return cachedTemplate;
}

function iconMarkup(deck: Deck, slide: Slide): string {
  if (!deck.icons_on || !slide.icon) return "";
  const svg = getIconSvg(slide.icon);
  if (!svg) return "";
  return `<div class="icon">${svg}</div>`;
}

function logoMarkup(deck: Deck, slideIndex: number, options: HtmlOptions): string {
  const logo = options.logo;
  if (!deck.logo_on || !logo) return "";
  const slots = logoSlots({
    slideCount: deck.slides.length,
    types: deck.slides.map((s) => s.type),
    allSlides: logo.allSlides,
  });
  if (!slots.includes(slideIndex)) return "";
  const pos = placeLogo({
    slideW: deck.size.w,
    slideH: deck.size.h,
    corner: logo.corner,
    size: logo.size,
    logoAspect: logo.aspect,
  });
  // Absolute offsets are measured from the slide edge, so the 60 px margin holds.
  const style = `left:${pos.x}px;top:${pos.y}px;width:${pos.width}px;height:${pos.height}px;opacity:${logoOpacity(logo.opacity)}`;
  return `<img class="logo" alt="" src="${escapeHtml(logo.dataUrl)}" style="${style}">`;
}

function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{\{([A-Z_]+)\}\}/g, (_m, key: string) => values[key] ?? "");
}

export function buildSlideHtml(deck: Deck, slideIndex: number, options: HtmlOptions = {}): string {
  const slide = deck.slides[slideIndex];
  if (!slide) throw new Error(`Slide ${slideIndex + 1} does not exist.`);
  const colors = resolveColors(deck.theme, deck.colors);
  const tokens = styleTokens(deck.styling);
  const bodyLines = slide.body.split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
  return fill(loadTemplate(), {
    TITLE_PLAIN: escapeHtml(slide.title),
    BG: colors.bg,
    TEXT: colors.text,
    ACCENT: colors.accent,
    MUTED: colors.muted,
    RADIUS: tokens.radius,
    BORDER: tokens.border,
    SHADOW: tokens.boxShadow,
    PADDING: tokens.padding,
    W: String(Math.round(deck.size.w)),
    H: String(Math.round(deck.size.h)),
    TYPE: slide.type,
    ICON: iconMarkup(deck, slide),
    TITLE: escapeHtml(slide.title),
    BODY: bodyLines.map((l) => `<p>${escapeHtml(l)}</p>`).join(""),
    LOGO: logoMarkup(deck, slideIndex, options),
  });
}

// One page holding every slide, for the PDF. Reuses the head of slide 1 and each slide's <main> block.
export function buildDeckHtml(deck: Deck, options: HtmlOptions = {}): string {
  const pages = deck.slides.map((_s, i) => buildSlideHtml(deck, i, options));
  const mains = pages.map((p) => {
    const m = /<main[\s\S]*<\/main>/.exec(p);
    return m ? m[0] : "";
  });
  return pages[0].replace(/<main[\s\S]*<\/main>/, () => mains.join("\n"));
}
