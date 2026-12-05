// Class tokens for the shared UI pieces. Every string is copied verbatim from a screen (cited) so that
// swapping a screen to these components changes no pixels and no accessible names. Copies that differ
// even by one class are kept as separate keys on purpose: do not normalise them without a visual check.

/** Offset focus ring. carousel-flow.tsx:70, settings-flow.tsx:284. */
export const focusRingOffset =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface";
const ring = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring";
const outline = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring";
const fieldFocus = "focus:border-focus-ring focus:outline-none focus:ring-2 focus:ring-focus-ring/40";

export const cls = {
  focusRing: focusRingOffset,
  ring,
  outline,
  /** Card surface. carousel-flow.tsx:407 and 27 other copies. */
  card: "rounded-xl border border-border bg-surface",
} as const;

export const BUTTON = {
  // --- primary (accent) ---
  /** voice-flow.tsx:200, week-flow.tsx:719, week-flow.tsx:786, daily-flow.tsx:408 */
  primary: `min-h-[40px] rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover ${ring} disabled:opacity-50`,
  /** carousel-flow.tsx:408 (btn), settings-flow.tsx:465 (btnPrimary) */
  "primary-offset": `min-h-[40px] rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50 ${focusRingOffset}`,
  /** page.tsx:129 */
  "primary-hero": `min-h-[42px] rounded-lg bg-accent px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-hover ${outline}`,
  /** week-flow.tsx:508 */
  "primary-38": `min-h-[38px] rounded-lg bg-accent px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover ${ring} disabled:opacity-50`,
  /** result-card.tsx:632 */
  "primary-36": `min-h-[36px] rounded-lg bg-accent px-3.5 py-1.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover ${ring} disabled:opacity-50`,
  /** perf-panel.tsx:431 */
  "primary-36-xs": `min-h-[36px] rounded-lg bg-accent px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-hover ${ring} disabled:opacity-50`,
  /** week-flow.tsx:831 (no disabled fade) */
  "primary-36-xs-nofade": `min-h-[36px] rounded-lg bg-accent px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-hover ${ring}`,
  /** post-card.tsx:384 (used with className="ml-auto") */
  "primary-34-xs": `min-h-[34px] rounded-md bg-accent px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-accent-hover ${ring} disabled:opacity-50`,
  // --- success ---
  /** week-flow.tsx:524 */
  "success-38": `min-h-[38px] rounded-lg bg-emerald-700 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 ${ring} disabled:opacity-50`,
  // --- secondary (bordered) ---
  /** voice-flow.tsx:191, daily-flow.tsx:473 */
  secondary: `min-h-[40px] rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm font-medium text-foreground transition-colors hover:border-accent/60 hover:bg-surface-elevated ${ring} disabled:opacity-50`,
  /** settings-flow.tsx:466 (btnSecondary) */
  "secondary-offset": `min-h-[40px] rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm font-medium text-foreground transition-colors hover:border-accent/60 hover:bg-surface-elevated disabled:cursor-not-allowed disabled:opacity-50 ${focusRingOffset}`,
  /** carousel-flow.tsx:409 (btn2) */
  "secondary-38-offset": `min-h-[38px] rounded-lg border border-border-strong bg-background px-3 py-2 text-sm font-medium text-foreground transition-colors hover:border-accent/60 hover:bg-surface-elevated disabled:cursor-not-allowed disabled:opacity-50 ${focusRingOffset}`,
  /** week-flow.tsx:33 (SECONDARY_BTN_CLASS) */
  "secondary-38": `min-h-[38px] rounded-lg border border-border-strong bg-background px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-surface-elevated ${ring} disabled:opacity-50`,
  /** result-card.tsx:467 (btnSecondary) */
  "secondary-36": `min-h-[36px] rounded-lg border border-border-strong bg-background px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:border-accent/60 hover:bg-surface-elevated ${ring} disabled:opacity-50`,
  /** perf-panel.tsx:231 */
  "secondary-36-xs": `min-h-[36px] rounded-lg border border-border-strong bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-surface-elevated ${ring} disabled:opacity-50`,
  /** perf-panel.tsx:239 */
  "secondary-36-xs-muted": `min-h-[36px] rounded-lg border border-border-strong bg-background px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-surface-elevated hover:text-foreground ${ring} disabled:opacity-50`,
  /** post-card.tsx:367 */
  "secondary-34-xs": `min-h-[34px] rounded-md border border-border-strong bg-background px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-surface-elevated ${ring} disabled:opacity-50`,
  /** post-card.tsx:375 (no font weight) */
  "secondary-34-xs-muted": `min-h-[34px] rounded-md border border-border-strong bg-background px-2.5 py-1 text-xs text-muted transition-colors hover:bg-surface-elevated hover:text-foreground ${ring} disabled:opacity-50`,
  /** post-card.tsx:310 */
  "secondary-32-xs": `min-h-[32px] rounded-md border border-border-strong bg-background px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-surface-elevated ${ring} disabled:opacity-50`,
  /** daily-flow.tsx:291 (surface, no disabled fade) */
  "surface-36-xs": `min-h-[36px] rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-accent/60 hover:bg-surface-elevated ${ring}`,
  /** result-card.tsx:797 (used with className="mt-3") */
  "surface-36-xs-tight": `min-h-[36px] rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-accent/60 hover:bg-surface-elevated ${ring} disabled:opacity-50`,
  /** nav.tsx:190 */
  "surface-32-xs-outline": `inline-flex min-h-[32px] items-center rounded-md border border-border-strong bg-surface px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-surface-elevated ${outline}`,
  /** nav.tsx:132 */
  "icon-36": `inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-surface-elevated ${outline} md:hidden`,
  // --- link ---
  /** voice-flow.tsx:167, result-card.tsx:553 */
  link: `inline-flex min-h-[32px] items-center rounded px-2 py-1 text-xs font-medium text-muted underline hover:text-foreground ${ring} disabled:opacity-50`,
  /** result-card.tsx:561 */
  "link-nofade": `inline-flex min-h-[32px] items-center rounded px-2 py-1 text-xs font-medium text-muted underline hover:text-foreground ${ring}`,
  /** post-card.tsx:252 */
  "link-accent": `inline-flex min-h-[32px] items-center self-start rounded px-2 py-1 text-xs font-medium text-accent-text underline hover:opacity-80 ${ring}`,
} as const;
export type ButtonVariant = keyof typeof BUTTON;

export const INPUT = {
  /** week-flow.tsx:30 (INPUT_CLASS) */
  field: `min-h-[38px] rounded-lg border border-border-strong bg-background px-3 py-2 text-sm font-normal text-foreground placeholder:text-muted ${fieldFocus}`,
  /** perf-panel.tsx:27 (FIELD_CLASS) */
  "field-tight": `min-h-[38px] rounded-lg border border-border-strong bg-background px-2.5 py-1.5 text-sm font-normal text-foreground placeholder:text-muted ${fieldFocus}`,
  /** week-flow.tsx:451 */
  "field-tight-w32": `min-h-[38px] w-32 rounded-lg border border-border-strong bg-background px-2.5 py-1.5 text-sm font-normal text-foreground placeholder:text-muted ${fieldFocus}`,
  /** post-card.tsx:354 */
  "field-xs": `min-h-[34px] w-full rounded-md border border-border-strong bg-background px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted ${fieldFocus}`,
  /** settings-flow.tsx:464 (inputSurface) */
  surface: `mt-1 min-h-[38px] w-full rounded-lg border border-border-strong bg-background px-3 py-1.5 text-sm text-foreground ${focusRingOffset}`,
  /** carousel-flow.tsx:410 (input) */
  offset: `min-h-[38px] w-full rounded-lg border border-border-strong bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted ${focusRingOffset}`,
  /** carousel-flow.tsx:686 (select) */
  "offset-auto": `min-h-[38px] rounded-lg border border-border-strong bg-background px-3 py-2 text-sm text-foreground ${focusRingOffset}`,
  /** page.tsx:121 */
  hero: `min-h-[42px] flex-1 rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm text-foreground placeholder:text-muted ${outline}`,
  /** daily-flow.tsx:394 */
  "select-xs": `min-h-[36px] rounded-lg border border-border-strong bg-background px-2.5 py-1.5 text-xs font-medium text-foreground ${ring} disabled:opacity-50`,
  /** result-card.tsx:604 */
  "select-sm": `min-h-[36px] rounded-lg border border-border-strong bg-background px-2.5 py-1.5 text-sm text-foreground ${ring}`,
  /** daily-flow.tsx:325 */
  "area-lg": `w-full rounded-lg border border-border-strong bg-background p-3 text-base text-foreground placeholder:text-muted ${ring}`,
  /** voice-flow.tsx:177 */
  area: `w-full rounded-lg border border-border-strong bg-background p-3 text-sm text-foreground placeholder:text-muted ${ring} disabled:opacity-50`,
  /** result-card.tsx:571 */
  "area-mono": `w-full rounded-lg border border-border-strong bg-background p-3.5 font-mono text-sm text-foreground ${ring}`,
} as const;
export type InputLook = keyof typeof INPUT;

export const LABEL = {
  /** settings-flow.tsx (5 copies) */
  block: "block text-xs font-medium text-muted",
  /** week-flow.tsx, perf-panel.tsx (5 copies) */
  "block-mb": "mb-1 block text-xs font-medium text-muted",
  /** perf-panel.tsx (1 copy, no weight) */
  "block-mb-plain": "mb-1 block text-xs text-muted",
  /** result-card.tsx (3 copies) */
  inline: "text-sm font-medium text-foreground",
  /** 1 copy */
  "block-sm": "block text-sm font-medium text-foreground",
  /** 1 copy */
  "inline-xs": "text-xs font-medium text-muted",
  /** daily-flow.tsx:361, 386 (switch labels) */
  switch: "cursor-pointer py-1 text-xs font-medium text-foreground",
  "sr-only": "sr-only",
} as const;
export type LabelLook = keyof typeof LABEL;

export const CHECKBOX = {
  label: {
    /** settings-flow.tsx:651, 661, 827; result-card.tsx:815, 826 */
    row: "flex min-h-[36px] cursor-pointer items-center gap-2 text-sm text-foreground",
    /** settings-flow.tsx:495 */
    "row-strong": "flex min-h-[36px] cursor-pointer items-center gap-2.5 text-sm font-medium text-foreground",
    /** carousel-flow.tsx:447, 456, 465 */
    card: "flex min-h-[40px] cursor-pointer items-center gap-2.5 rounded-lg border border-border-strong bg-background px-3 py-2 text-sm text-foreground hover:border-accent/60",
    /** week-flow.tsx:708 (used with className="mt-4") */
    "inline-muted": "inline-flex min-h-[36px] cursor-pointer items-center gap-2 text-sm text-muted",
    /** post-card.tsx:293 */
    compact: "inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 text-muted",
  },
  input: {
    /** carousel-flow.tsx:452, settings-flow.tsx:501 */
    plain: `h-4 w-4 accent-accent ${ring}`,
    /** result-card.tsx:821, 831 */
    boxed: `h-4 w-4 rounded border-border-strong bg-background accent-accent ${ring}`,
    /** week-flow.tsx:713, post-card.tsx:304 */
    "boxed-focus": "h-4 w-4 rounded border-border-strong bg-background accent-accent focus:ring-2 focus:ring-focus-ring",
  },
} as const;

export const RADIO = {
  /** carousel-flow.tsx:107 and every settings radio */
  input: `accent-accent ${ring}`,
  label: {
    /** carousel-flow.tsx:95, 482 */
    card: "flex min-h-[38px] cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-sm transition-colors",
    /** settings-flow.tsx:531 (theme) */
    "card-tall": "flex min-h-[38px] cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors",
    /** settings-flow.tsx:751, 787 (variants, length) */
    "card-sm": "flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm transition-colors",
    /** settings-flow.tsx:577, 596, 615 (styling) */
    plain: "flex min-h-[32px] cursor-pointer items-center gap-2 text-sm text-foreground",
  },
  active: "border-accent bg-accent-soft text-foreground",
  idle: "border-border-strong bg-background text-muted hover:border-accent/60 hover:text-foreground",
  /** carousel-flow.tsx:498, settings-flow.tsx:546 */
  swatchWrap: "flex overflow-hidden rounded border border-border-strong",
  swatch: "inline-block h-3.5 w-3.5",
} as const;
export type RadioLook = keyof typeof RADIO.label;

/** Banner tones. danger/success/warning from every role=alert/status copy; neutral and accent are one-offs. */
export const BANNER_TONE = {
  danger: "border-danger-border bg-danger-bg",
  success: "border-success-border bg-success-bg",
  warning: "border-warning-border bg-warning-bg",
  /** result-card.tsx:667 */
  neutral: "border-border bg-background",
  /** carousel-flow.tsx:417 */
  accent: "border-accent/30 bg-accent-soft",
} as const;
export const BANNER_INK = {
  danger: "text-danger-text",
  success: "text-success-text",
  warning: "text-warning-text",
  neutral: "text-muted",
  accent: "text-foreground",
} as const;
export type BannerTone = keyof typeof BANNER_TONE;
/** p-3: daily/week/voice; px-4 py-3: settings/carousel top; px-3 py-2: carousel export; p-2.5: perf/result; p-2: post-card */
export type BannerPad = "p-2" | "p-2.5" | "p-3" | "px-3 py-2" | "px-4 py-3";

// Literal class names (never built by interpolation) so Tailwind's scanner sees every one.
export const RADIUS = { lg: "rounded-lg", md: "rounded-md" } as const;
export const TEXT_SIZE = { sm: "text-sm", xs: "text-xs" } as const;

export function bannerClass(tone: BannerTone, pad: BannerPad, size: keyof typeof TEXT_SIZE, radius: keyof typeof RADIUS = "lg"): string {
  return `${RADIUS[radius]} border ${BANNER_TONE[tone]} ${pad} ${TEXT_SIZE[size]} ${BANNER_INK[tone]}`;
}

export const STATUS_INK = { muted: "text-muted", success: "text-success-text", foreground: "text-foreground" } as const;
export type StatusInk = keyof typeof STATUS_INK;

/** Join class parts, skipping empty ones, so prefixes and suffixes keep the original word order. */
export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}
