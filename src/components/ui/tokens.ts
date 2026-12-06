export const focusRingOffset =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface";
const ring = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring";
const outline = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring";
const fieldFocus = "focus:border-focus-ring focus:outline-none focus:ring-2 focus:ring-focus-ring/40";

export const cls = {
  focusRing: focusRingOffset,
  ring,
  outline,
  card: "rounded-xl border border-border bg-surface",
} as const;

export const BUTTON = {
  primary: `min-h-[40px] rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover ${ring} disabled:opacity-50`,
  "primary-offset": `min-h-[40px] rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50 ${focusRingOffset}`,
  "primary-hero": `min-h-[42px] rounded-lg bg-accent px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-hover ${outline}`,
  "primary-38": `min-h-[38px] rounded-lg bg-accent px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover ${ring} disabled:opacity-50`,
  "primary-36": `min-h-[36px] rounded-lg bg-accent px-3.5 py-1.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover ${ring} disabled:opacity-50`,
  "primary-36-xs": `min-h-[36px] rounded-lg bg-accent px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-hover ${ring} disabled:opacity-50`,
  "primary-36-xs-nofade": `min-h-[36px] rounded-lg bg-accent px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-hover ${ring}`,
  "primary-34-xs": `min-h-[34px] rounded-md bg-accent px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-accent-hover ${ring} disabled:opacity-50`,
  "success-38": `min-h-[38px] rounded-lg bg-emerald-700 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 ${ring} disabled:opacity-50`,
  secondary: `min-h-[40px] rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm font-medium text-foreground transition-colors hover:border-accent/60 hover:bg-surface-elevated ${ring} disabled:opacity-50`,
  "secondary-offset": `min-h-[40px] rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm font-medium text-foreground transition-colors hover:border-accent/60 hover:bg-surface-elevated disabled:cursor-not-allowed disabled:opacity-50 ${focusRingOffset}`,
  "secondary-38-offset": `min-h-[38px] rounded-lg border border-border-strong bg-background px-3 py-2 text-sm font-medium text-foreground transition-colors hover:border-accent/60 hover:bg-surface-elevated disabled:cursor-not-allowed disabled:opacity-50 ${focusRingOffset}`,
  "secondary-38": `min-h-[38px] rounded-lg border border-border-strong bg-background px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-surface-elevated ${ring} disabled:opacity-50`,
  "secondary-36": `min-h-[36px] rounded-lg border border-border-strong bg-background px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:border-accent/60 hover:bg-surface-elevated ${ring} disabled:opacity-50`,
  "secondary-36-xs": `min-h-[36px] rounded-lg border border-border-strong bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-surface-elevated ${ring} disabled:opacity-50`,
  "secondary-36-xs-muted": `min-h-[36px] rounded-lg border border-border-strong bg-background px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-surface-elevated hover:text-foreground ${ring} disabled:opacity-50`,
  "secondary-34-xs": `min-h-[34px] rounded-md border border-border-strong bg-background px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-surface-elevated ${ring} disabled:opacity-50`,
  "secondary-34-xs-muted": `min-h-[34px] rounded-md border border-border-strong bg-background px-2.5 py-1 text-xs text-muted transition-colors hover:bg-surface-elevated hover:text-foreground ${ring} disabled:opacity-50`,
  "secondary-32-xs": `min-h-[32px] rounded-md border border-border-strong bg-background px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-surface-elevated ${ring} disabled:opacity-50`,
  "surface-36-xs": `min-h-[36px] rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-accent/60 hover:bg-surface-elevated ${ring}`,
  "surface-36-xs-tight": `min-h-[36px] rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-accent/60 hover:bg-surface-elevated ${ring} disabled:opacity-50`,
  "surface-32-xs-outline": `inline-flex min-h-[32px] items-center rounded-md border border-border-strong bg-surface px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-surface-elevated ${outline}`,
  "icon-36": `inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-surface-elevated ${outline} md:hidden`,
  link: `inline-flex min-h-[32px] items-center rounded px-2 py-1 text-xs font-medium text-muted underline hover:text-foreground ${ring} disabled:opacity-50`,
  "link-nofade": `inline-flex min-h-[32px] items-center rounded px-2 py-1 text-xs font-medium text-muted underline hover:text-foreground ${ring}`,
  "link-accent": `inline-flex min-h-[32px] items-center self-start rounded px-2 py-1 text-xs font-medium text-accent-text underline hover:opacity-80 ${ring}`,
} as const;
export type ButtonVariant = keyof typeof BUTTON;

export const INPUT = {
  field: `min-h-[38px] rounded-lg border border-border-strong bg-background px-3 py-2 text-sm font-normal text-foreground placeholder:text-muted ${fieldFocus}`,
  "field-tight": `min-h-[38px] rounded-lg border border-border-strong bg-background px-2.5 py-1.5 text-sm font-normal text-foreground placeholder:text-muted ${fieldFocus}`,
  "field-tight-w32": `min-h-[38px] w-32 rounded-lg border border-border-strong bg-background px-2.5 py-1.5 text-sm font-normal text-foreground placeholder:text-muted ${fieldFocus}`,
  "field-xs": `min-h-[34px] w-full rounded-md border border-border-strong bg-background px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted ${fieldFocus}`,
  surface: `mt-1 min-h-[38px] w-full rounded-lg border border-border-strong bg-background px-3 py-1.5 text-sm text-foreground ${focusRingOffset}`,
  offset: `min-h-[38px] w-full rounded-lg border border-border-strong bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted ${focusRingOffset}`,
  "offset-auto": `min-h-[38px] rounded-lg border border-border-strong bg-background px-3 py-2 text-sm text-foreground ${focusRingOffset}`,
  hero: `min-h-[42px] flex-1 rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm text-foreground placeholder:text-muted ${outline}`,
  "select-xs": `min-h-[36px] rounded-lg border border-border-strong bg-background px-2.5 py-1.5 text-xs font-medium text-foreground ${ring} disabled:opacity-50`,
  "select-sm": `min-h-[36px] rounded-lg border border-border-strong bg-background px-2.5 py-1.5 text-sm text-foreground ${ring}`,
  "select-field": `min-h-[38px] rounded-lg border border-border-strong bg-background px-2.5 py-1.5 text-sm font-normal text-foreground ${fieldFocus}`,
  "select-field-xs": `min-h-[34px] rounded-md border border-border-strong bg-background px-2 py-1 text-xs text-foreground ${fieldFocus}`,
  "area-lg": `w-full rounded-lg border border-border-strong bg-background p-3 text-base text-foreground placeholder:text-muted ${ring}`,
  area: `w-full rounded-lg border border-border-strong bg-background p-3 text-sm text-foreground placeholder:text-muted ${ring} disabled:opacity-50`,
  "area-mono": `w-full rounded-lg border border-border-strong bg-background p-3.5 font-mono text-sm text-foreground ${ring}`,
} as const;
export type InputLook = keyof typeof INPUT;

export const LABEL = {
  block: "block text-xs font-medium text-muted",
  "block-mb": "mb-1 block text-xs font-medium text-muted",
  "block-mb-plain": "mb-1 block text-xs text-muted",
  inline: "text-sm font-medium text-foreground",
  "block-sm": "block text-sm font-medium text-foreground",
  "inline-xs": "text-xs font-medium text-muted",
  switch: "cursor-pointer py-1 text-xs font-medium text-foreground",
  "sr-only": "sr-only",
  inherit: "",
} as const;
export type LabelLook = keyof typeof LABEL;

export const CHECKBOX = {
  label: {
    row: "flex min-h-[36px] cursor-pointer items-center gap-2 text-sm text-foreground",
    "row-strong": "flex min-h-[36px] cursor-pointer items-center gap-2.5 text-sm font-medium text-foreground",
    card: "flex min-h-[40px] cursor-pointer items-center gap-2.5 rounded-lg border border-border-strong bg-background px-3 py-2 text-sm text-foreground hover:border-accent/60",
    "inline-muted": "inline-flex min-h-[36px] cursor-pointer items-center gap-2 text-sm text-muted",
    compact: "inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 text-muted",
  },
  input: {
    plain: `h-4 w-4 accent-accent ${ring}`,
    boxed: `h-4 w-4 rounded border-border-strong bg-background accent-accent ${ring}`,
    "boxed-focus": "h-4 w-4 rounded border-border-strong bg-background accent-accent focus:ring-2 focus:ring-focus-ring",
  },
} as const;

export const RADIO = {
  input: `accent-accent ${ring}`,
  label: {
    card: "flex min-h-[38px] cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-sm transition-colors",
    "card-tall": "flex min-h-[38px] cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors",
    "card-sm": "flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm transition-colors",
    plain: "flex min-h-[32px] cursor-pointer items-center gap-2 text-sm text-foreground",
  },
  active: "border-accent bg-accent-soft text-foreground",
  idle: "border-border-strong bg-background text-muted hover:border-accent/60 hover:text-foreground",
  swatchWrap: "flex overflow-hidden rounded border border-border-strong",
  swatch: "inline-block h-3.5 w-3.5",
} as const;
export type RadioLook = keyof typeof RADIO.label;

export const BANNER_TONE = {
  danger: "border-danger-border bg-danger-bg",
  success: "border-success-border bg-success-bg",
  warning: "border-warning-border bg-warning-bg",
  neutral: "border-border bg-background",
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
export type BannerPad = "p-2" | "p-2.5" | "p-3" | "px-3 py-2" | "px-3 py-2.5" | "px-4 py-3";

export const RADIUS = { lg: "rounded-lg", md: "rounded-md" } as const;
export const TEXT_SIZE = { sm: "text-sm", xs: "text-xs" } as const;

export function bannerClass(tone: BannerTone, pad: BannerPad, size: keyof typeof TEXT_SIZE, radius: keyof typeof RADIUS = "lg"): string {
  return `${RADIUS[radius]} border ${BANNER_TONE[tone]} ${pad} ${TEXT_SIZE[size]} ${BANNER_INK[tone]}`;
}

export const STATUS_INK = { muted: "text-muted", success: "text-success-text", foreground: "text-foreground" } as const;
export type StatusInk = keyof typeof STATUS_INK;

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}
