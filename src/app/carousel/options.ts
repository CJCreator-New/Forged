import { PLATFORM_LABELS } from "../../lib/client/parsers";
import type { ResponseOf } from "../../lib/client/api";
import type { Deck, Slide } from "../../lib/deck/schema";
import { CARDS as CARD_IDS, CORNERS as CORNER_IDS, PADDINGS as PADDING_IDS, type Card, type Corner, type Padding } from "../../lib/deck/styling";
import { DEFAULT_THEME, HEX_RE, THEME_NAMES, THEMES as THEME_PALETTES, type Colors as Palette, type ThemeName } from "../../lib/deck/themes";
import { PLATFORMS, type Channel } from "../../lib/schemas/enums";

export type FeatureRow = ResponseOf<"GET /api/features">[number];
export type PreviewSlide = Omit<Slide, "type" | "icon"> & { type: string };
export type ColorInputs = Record<keyof Palette, string>;
export type Opt<V extends string> = { value: V; label: string; swatch?: string[] };

export type CarouselSettings = {
  render: boolean;
  icons: boolean;
  logoOn: boolean;
  theme: ThemeName;
  corner: Corner;
  card: Card;
  padding: Padding;
};

export const DEFAULT_SETTINGS: CarouselSettings = {
  render: false,
  icons: false,
  logoOn: false,
  theme: "clean-light",
  corner: "rounded",
  card: "flat",
  padding: "medium",
};

const opts = <V extends string>(values: readonly V[], labels: string): Opt<V>[] => {
  const names = labels.split("|");
  return values.map((value, i) => ({ value, label: names[i] }));
};

export const THEMES: Opt<ThemeName>[] = opts(THEME_NAMES, "Clean light|Dark tech|Warm paper").map((o) => {
  const p = THEME_PALETTES[o.value];
  return { ...o, swatch: [p.bg, p.text, p.accent] };
});
export const CORNERS = opts(CORNER_IDS, "Square|Rounded|Very rounded");
export const CARDS = opts(CARD_IDS, "Flat|Outlined|Shadow");
export const PADDINGS = opts(PADDING_IDS, "Small|Medium|Large");
export const CHANNELS: Opt<Channel>[] = PLATFORMS.map((value) => ({ value, label: PLATFORM_LABELS[value] }));
export const COLOR_FIELDS = [["bg", "Background"], ["text", "Text"], ["accent", "Accent"], ["muted", "Muted text"]] as const;
export const EMPTY_COLORS: ColorInputs = { bg: "", text: "", accent: "", muted: "" };
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const oneOf = <V extends string>(list: readonly V[], v: unknown, fallback: V): V => list.find((item) => item === v) ?? fallback;
const field = (v: unknown, key: string): unknown => (v !== null && typeof v === "object" ? (v as Record<string, unknown>)[key] : undefined);

export function settingsFromRows(rows: readonly FeatureRow[]): CarouselSettings {
  const get = (k: string) => rows.find((r) => r.key === k)?.currentValue;
  const s = get("styling");
  return {
    render: get("carousel_render") === true,
    icons: get("icons") === true,
    logoOn: field(get("logo"), "enabled") === true,
    theme: oneOf(THEME_NAMES, get("theme"), "clean-light"),
    corner: oneOf(CORNER_IDS, field(s, "corner"), "rounded"),
    card: oneOf(CARD_IDS, field(s, "card"), "flat"),
    padding: oneOf(PADDING_IDS, field(s, "padding"), "medium"),
  };
}

export const FEATURES_LOAD_ERROR = "Could not load feature switches.";

export function initialSettings(rows: readonly FeatureRow[] | null): { settings: CarouselSettings; loadError: string } {
  return rows ? { settings: settingsFromRows(rows), loadError: "" } : { settings: DEFAULT_SETTINGS, loadError: FEATURES_LOAD_ERROR };
}

export const isBadColor = (v: string) => v !== "" && !HEX_RE.test(v);

export const badColorFields = (colors: ColorInputs) => COLOR_FIELDS.filter(([k]) => isBadColor(colors[k]));

export const colorOverrides = (colors: ColorInputs): Partial<ColorInputs> =>
  Object.fromEntries(Object.entries(colors).filter(([, v]) => v !== ""));

export function basePaletteOf(theme: ThemeName): Palette {
  return THEME_PALETTES[theme] ?? THEME_PALETTES[DEFAULT_THEME];
}

export function previewPalette(theme: ThemeName, colors: ColorInputs): Palette {
  const base = basePaletteOf(theme);
  const pick = (k: keyof Palette) => (HEX_RE.test(colors[k]) ? colors[k] : base[k]);
  return { bg: pick("bg"), text: pick("text"), accent: pick("accent"), muted: pick("muted") };
}

export function sampleSlides(angle: string, topic: string, channel: Channel): PreviewSlide[] {
  return [
    {
      type: "hook",
      title: angle.trim() || "Why repeatable systems beat bursts of inspiration",
      body: topic.trim()
        ? `Topic: ${topic.trim()}\nSwipe through to see the framework.`
        : "A clean 4:5 editorial frame updates live as you adjust theme, corners, card style, padding, and hex overrides.",
    },
    { type: "point", title: "1. Start with one sharp angle", body: "Focused decks keep one idea per slide so readers scan effortlessly on mobile." },
    {
      type: "cta",
      title: "Save this framework for your next post",
      body: `Formatted for ${CHANNELS.find((c) => c.value === channel)?.label ?? "Facebook"} 4:5 portrait export.`,
    },
  ];
}

export const str = (v: unknown) => (typeof v === "string" ? v : null);

export const clampIndex = (i: number, length: number) => Math.min(Math.max(0, i), length - 1);

export const STAGES = ["look", "slides", "render"] as const;
export type Stage = (typeof STAGES)[number];
export type StageState = "done" | "current" | "todo";
export const STAGE_LABELS: Record<Stage, string> = { look: "Look", slides: "Slides", render: "Render" };

export const isPrefilled = (topic: string, angle: string, format: string) => format === "carousel" || topic !== "" || angle !== "";

export const initialStage = (prefilled: boolean): Stage => (prefilled ? "slides" : "look");

export function stageStates(stage: Stage, slideCount: number, fileCount: number): Record<Stage, StageState> {
  const rest: Record<Stage, StageState> = { look: "done", slides: slideCount > 0 ? "done" : "todo", render: fileCount > 0 ? "done" : "todo" };
  return { ...rest, [stage]: "current" };
}

export type RenderGate = "on" | "unsaved" | "off";

export const renderGate = (local: boolean, saved: boolean): RenderGate => (!local ? "off" : saved ? "on" : "unsaved");

export const GATE_HELP: Record<RenderGate, string> = {
  on: "On and saved. Slides and images can be made.",
  unsaved: "On, but not saved yet. Save your defaults to use it.",
  off: "Off. Slides and images cannot be made until this is on and saved.",
};

export const labelOf = <V extends string>(options: readonly Opt<V>[], value: V): string => options.find((o) => o.value === value)?.label ?? value;

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function colorSummary(colors: ColorInputs): { text: string; bad: boolean } {
  const bad = badColorFields(colors).length;
  if (bad > 0) return { text: `${bad} to fix`, bad: true };
  const set = Object.keys(colorOverrides(colors)).length;
  return { text: set === 0 ? "Theme colours" : `${set} custom`, bad: false };
}

export const logoSummary = (on: boolean, logo: { present: boolean; kind: string | null }) =>
  `${on ? "On" : "Off"} · ${logo.present && logo.kind ? `${logo.kind.toUpperCase()} file` : "no file"}`;

export function folderOf(files: readonly string[]): string {
  const first = files[0] ?? "";
  const cut = first.lastIndexOf("/");
  return cut > 0 ? `content/${first.slice(0, cut)}` : "content";
}

export const bodyLine = (body: string) =>
  body
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join(" · ");

export const deckRef = (date: string, channel: Channel) => `${date || "no date yet"} · ${labelOf(CHANNELS, channel)}`;

export type SavedDeckState = { deck: Deck | null; path: string; activeSlideIdx: number; skipped: boolean };

export function applyDeckResponse(
  prev: SavedDeckState,
  res: { ok: boolean; data: unknown },
  errFallback: (d: unknown) => string,
): { next: SavedDeckState; error: string; replaced: boolean } {
  if (!res.ok) return { next: prev, error: errFallback(res.data), replaced: false };
  const d = res.data;
  if (d !== null && typeof d === "object") {
    if ("skipped" in d && d.skipped === true) {
      return { next: { ...prev, skipped: true }, error: "", replaced: false };
    }
    if ("error" in d && typeof d.error === "string") {
      const errs = "errors" in d && Array.isArray(d.errors) ? d.errors.join(" ") : "";
      return { next: prev, error: `${d.error} ${errs}`.trim(), replaced: false };
    }
    if ("deck" in d && d.deck !== null && typeof d.deck === "object") {
      const path = "path" in d ? String(d.path ?? "") : "";
      return { next: { deck: d.deck as Deck, path, activeSlideIdx: 0, skipped: false }, error: "", replaced: true };
    }
  }
  return { next: prev, error: "", replaced: false };
}

export function previewState(
  savedDeck: Deck | null,
  settings: CarouselSettings,
  palette: Palette,
  channel: Channel,
  angle: string,
  topic: string,
): { settings: CarouselSettings; palette: Palette; channel: Channel; slides: PreviewSlide[]; isSample: boolean } {
  if (savedDeck) {
    return {
      isSample: false,
      slides: savedDeck.slides,
      channel: savedDeck.channel,
      palette: savedDeck.colors,
      settings: {
        ...settings,
        theme: savedDeck.theme,
        corner: savedDeck.styling.corner,
        card: savedDeck.styling.card,
        padding: savedDeck.styling.padding,
        icons: savedDeck.icons_on,
        logoOn: savedDeck.logo_on,
      },
    };
  }
  return { isSample: true, slides: sampleSlides(angle, topic, channel), channel, palette, settings };
}
