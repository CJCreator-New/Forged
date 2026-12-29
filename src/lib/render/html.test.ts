import { describe, expect, it } from "vitest";
import { buildDeckHtml, buildSlideHtml, escapeHtml, type LogoRenderOptions } from "./html";
import { sampleDeck } from "./fixtures";
import { getIconSvg, resolveIconSvgs } from "../icons";

const logo: LogoRenderOptions = {
  dataUrl: "data:image/png;base64,AAAA",
  aspect: 2,
  corner: "top-right",
  size: "small",
  allSlides: false,
};

describe("escapeHtml", () => {
  it("escapes angle brackets, ampersands and quotes", () => {
    expect(escapeHtml(`<b>"a" & 'b'</b>`)).toBe("&lt;b&gt;&quot;a&quot; &amp; &#39;b&#39;&lt;/b&gt;");
  });
});

describe("buildSlideHtml", () => {
  it("never injects raw text", () => {
    const deck = sampleDeck();
    deck.slides[1].title = `<script>alert("x")</script>`;
    deck.slides[1].body = "a & b <i>";
    const html = buildSlideHtml(deck, 1);
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("a &amp; b &lt;i&gt;");
  });

  it("has no external URLs", () => {
    expect(buildSlideHtml(sampleDeck(), 0)).not.toMatch(/https?:\/\//);
  });

  it("has no icon markup when icons are off", () => {
    expect(buildSlideHtml(sampleDeck(), 0)).not.toContain('class="icon"');
  });

  it("uses only the icon set markup when icons are on", () => {
    const deck = { ...sampleDeck(), icons_on: true };
    const svg = getIconSvg("cpu");
    expect(svg).not.toBeNull();
    expect(buildSlideHtml(deck, 0, { icons: resolveIconSvgs(["cpu"]) })).toContain(`<div class="icon">${svg}</div>`);
  });

  it("has no icon markup when no SVGs are passed in", () => {
    const deck = { ...sampleDeck(), icons_on: true };
    expect(buildSlideHtml(deck, 0)).not.toContain('class="icon"');
  });

  it("omits the icon for an unknown name", () => {
    const deck = { ...sampleDeck(), icons_on: true };
    deck.slides[1].icon = "not-a-real-icon";
    const html = buildSlideHtml(deck, 1, { icons: resolveIconSvgs(deck.slides.map((s) => s.icon)) });
    expect(html).not.toContain('class="icon"');
    expect(html).not.toContain("<svg");
  });

  it("shows the logo only when logo is on and the slide is a slot", () => {
    const deck = { ...sampleDeck(), logo_on: true };
    expect(buildSlideHtml(deck, 0, { logo })).toContain('class="logo"');
    expect(buildSlideHtml(deck, 6, { logo })).toContain('class="logo"');
    expect(buildSlideHtml(deck, 2, { logo })).not.toContain('class="logo"');
    expect(buildSlideHtml(deck, 2, { logo: { ...logo, allSlides: true } })).toContain('class="logo"');
    expect(buildSlideHtml({ ...deck, logo_on: false }, 0, { logo })).not.toContain('class="logo"');
    expect(buildSlideHtml(deck, 0, {})).not.toContain('class="logo"');
  });

  it("builds a deck page with one main block per slide", () => {
    const html = buildDeckHtml(sampleDeck());
    expect(html.match(/<main /g)).toHaveLength(7);
    expect(html.match(/<html/g)).toHaveLength(1);
  });

  it("wraps long unbroken words in slide titles and body paragraphs", () => {
    const html = buildSlideHtml(sampleDeck(), 0);
    expect(html).toMatch(/\.title\s*\{[^}]*overflow-wrap:\s*anywhere;/);
    expect(html).toMatch(/\.title\s*\{[^}]*word-break:\s*break-word;/);
    expect(html).toMatch(/\.body p\s*\{[^}]*overflow-wrap:\s*anywhere;/);
    expect(html).toMatch(/\.body p\s*\{[^}]*word-break:\s*break-word;/);
  });
});
