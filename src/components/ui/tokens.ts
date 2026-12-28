export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

export const focusRingOffset = "";

export const cls = {
  focusRing: "",
  ring: "",
  outline: "",
  card: "rounded-xl border border-border bg-surface shadow-1",
  well: "rounded-lg border border-border bg-sunken",
  overline: "text-overline uppercase",
  meta: "text-meta text-subtle",
  num: "tabular-nums",
  path: "font-mono text-xs text-muted",
  selected: "border-accent bg-accent-soft text-foreground forced-colors:outline forced-colors:outline-2",
} as const;

const BTN =
  "inline-flex max-w-full shrink-0 items-center justify-center gap-2 border text-center font-medium transition-[background-color,border-color,color,box-shadow,scale] active:scale-98 disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50";

export const BUTTON_SIZE = {
  md: "min-h-(--control) rounded-lg px-4 text-sm",
  sm: "min-h-(--control-sm) rounded-md px-3 text-meta",
} as const;
export type ButtonSize = keyof typeof BUTTON_SIZE;

export const BUTTON_VARIANT = {
  primary: "border-transparent bg-accent font-semibold text-on-accent shadow-1 inset-shadow-highlight hover:bg-accent-hover",
  secondary: "border-border-strong bg-surface text-foreground hover:bg-sunken",
  ghost: "border-transparent bg-transparent text-muted hover:bg-sunken hover:text-foreground",
  danger: "border-danger-border bg-surface text-danger-text hover:bg-danger-bg",
  link: "border-transparent bg-transparent text-accent-text underline underline-offset-4 hover:text-accent-hover",
  "link-muted": "border-transparent bg-transparent text-muted underline underline-offset-4 hover:text-foreground",
} as const;
export type ButtonKind = keyof typeof BUTTON_VARIANT;

const LEGACY_BUTTON = {
  "primary-offset": ["primary", "md"],
  "primary-hero": ["primary", "md"],
  "primary-38": ["primary", "md"],
  "primary-36": ["primary", "md"],
  "primary-36-xs": ["primary", "sm"],
  "primary-36-xs-nofade": ["primary", "sm"],
  "primary-34-xs": ["primary", "sm"],
  "success-38": ["primary", "md"],
  "secondary-offset": ["secondary", "md"],
  "secondary-38-offset": ["secondary", "md"],
  "secondary-38": ["secondary", "md"],
  "secondary-36": ["secondary", "md"],
  "secondary-36-xs": ["secondary", "sm"],
  "secondary-36-xs-muted": ["secondary", "sm"],
  "secondary-34-xs": ["secondary", "sm"],
  "secondary-34-xs-muted": ["secondary", "sm"],
  "secondary-32-xs": ["secondary", "sm"],
  "surface-36-xs": ["secondary", "sm"],
  "surface-36-xs-tight": ["secondary", "sm"],
  "surface-32-xs-outline": ["secondary", "sm"],
  "icon-36": ["secondary", "sm"],
  "link-nofade": ["link-muted", "sm"],
  "link-accent": ["link", "sm"],
} as const satisfies Record<string, readonly [ButtonKind, ButtonSize]>;
export type LegacyButtonVariant = keyof typeof LEGACY_BUTTON;
export type ButtonVariant = ButtonKind | LegacyButtonVariant;

const LINK_BUTTON = "min-h-(--control-sm) rounded-md px-1 text-meta";
const isLinkKind = (kind: ButtonKind) => kind === "link" || kind === "link-muted";

export function buttonClass(variant: ButtonVariant = "secondary", size?: ButtonSize): string {
  const legacy = variant in LEGACY_BUTTON ? LEGACY_BUTTON[variant as LegacyButtonVariant] : null;
  const kind: ButtonKind = legacy ? legacy[0] : (variant as ButtonKind);
  if (isLinkKind(kind)) return cx(BTN, LINK_BUTTON, BUTTON_VARIANT[kind]);
  return cx(BTN, BUTTON_SIZE[size ?? (legacy ? legacy[1] : "md")], BUTTON_VARIANT[kind]);
}

const LINK_TONE = {
  accent: "text-accent-text hover:text-accent-hover",
  muted: "text-muted hover:text-foreground",
} as const;

export function linkClass(tone: keyof typeof LINK_TONE = "accent"): string {
  return cx("rounded-xs font-medium underline underline-offset-4 transition-colors", LINK_TONE[tone]);
}

export const ICON_BUTTON_SIZE = {
  md: "size-(--control) rounded-lg",
  sm: "size-(--control-sm) rounded-md",
} as const;

export function iconButtonClass(variant: ButtonKind = "ghost", size: ButtonSize = "md"): string {
  return cx(BTN, ICON_BUTTON_SIZE[size], BUTTON_VARIANT[variant], "px-0");
}

const CONTROL =
  "border border-border-strong bg-surface text-foreground transition-[border-color,box-shadow] placeholder:text-subtle aria-invalid:border-danger-text disabled:bg-sunken disabled:opacity-60";

export const CONTROL_SIZE = {
  md: "min-h-(--control) rounded-lg px-3 text-base",
  sm: "min-h-(--control-sm) rounded-md px-2.5 text-sm",
  lg: "min-h-14 rounded-lg px-4 text-read sm:text-lg",
} as const;
export type ControlSize = keyof typeof CONTROL_SIZE;

export function controlClass(size: ControlSize = "md"): string {
  return cx(CONTROL, CONTROL_SIZE[size]);
}

export const TEXTAREA = cx(CONTROL, "block w-full rounded-lg p-3 text-base");

const LEGACY_INPUT = {
  field: controlClass("md"),
  "field-tight": controlClass("md"),
  "field-tight-w32": cx(controlClass("md"), "w-32"),
  "field-xs": cx(controlClass("sm"), "w-full"),
  surface: cx(controlClass("md"), "mt-1 w-full"),
  offset: cx(controlClass("md"), "w-full"),
  "offset-auto": controlClass("md"),
  hero: cx(controlClass("md"), "flex-1"),
  "select-xs": controlClass("sm"),
  "select-sm": controlClass("sm"),
  "select-field": controlClass("md"),
  "select-field-xs": controlClass("sm"),
  "area-lg": TEXTAREA,
  area: TEXTAREA,
  "area-mono": cx(TEXTAREA, "font-mono text-sm"),
} as const;
export const INPUT = LEGACY_INPUT;
export type InputLook = keyof typeof LEGACY_INPUT;

export const LABEL = {
  field: "block text-sm font-medium text-foreground",
  block: "block text-meta font-medium text-foreground",
  "block-mb": "mb-1.5 block text-meta font-medium text-foreground",
  "block-mb-plain": "mb-1.5 block text-meta text-muted",
  inline: "text-sm font-medium text-foreground",
  "block-sm": "block text-sm font-medium text-foreground",
  "inline-xs": "text-meta font-medium text-muted",
  switch: "py-1 text-sm font-medium text-foreground",
  "sr-only": "sr-only",
  inherit: "",
} as const;
export type LabelLook = keyof typeof LABEL;

const CHECK_INPUT = "size-4.5 shrink-0 accent-accent";

export const CHECKBOX = {
  label: {
    row: "flex min-h-(--control) items-center gap-2.5 text-sm text-foreground",
    "row-strong": "flex min-h-(--control) items-center gap-2.5 text-sm font-medium text-foreground",
    card: "flex min-h-(--control) items-center gap-2.5 rounded-lg border border-border-strong bg-surface px-3 text-sm text-foreground hover:bg-sunken",
    "inline-muted": "inline-flex min-h-(--control) items-center gap-2.5 text-sm text-muted",
    compact: "inline-flex min-h-(--control-sm) items-center gap-2 text-muted",
  },
  input: {
    plain: CHECK_INPUT,
    boxed: CHECK_INPUT,
    "boxed-focus": CHECK_INPUT,
  },
} as const;

export const RADIO = {
  input: "accent-accent",
  label: {
    card: "flex min-h-(--control) items-center gap-2 rounded-lg border px-3 text-sm transition-colors",
    "card-tall": "flex min-h-(--control) items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors",
    "card-sm": "flex min-h-(--control) items-center gap-2 rounded-lg border px-3 text-sm transition-colors",
    plain: "flex min-h-(--control-sm) items-center gap-2 text-sm text-foreground",
  },
  active: cls.selected,
  idle: "border-border-strong bg-surface text-muted hover:bg-sunken hover:text-foreground",
  swatchWrap: "flex overflow-hidden rounded-xs border border-border-strong",
  swatch: "inline-block size-3.5",
} as const;
export type RadioLook = keyof typeof RADIO.label;

export const TONE = {
  neutral: { box: "border-border bg-sunken", ink: "text-muted" },
  accent: { box: "border-accent-line bg-accent-soft", ink: "text-accent-text" },
  success: { box: "border-success-border bg-success-bg", ink: "text-success-text" },
  warning: { box: "border-warning-border bg-warning-bg", ink: "text-warning-text" },
  danger: { box: "border-danger-border bg-danger-bg", ink: "text-danger-text" },
} as const;
export type Tone = keyof typeof TONE;
export type BannerTone = Tone;
export type BannerPad = "p-2" | "p-2.5" | "p-3" | "px-3 py-2" | "px-3 py-2.5" | "px-4 py-3";

export const TEXT_SIZE = { sm: "text-sm", xs: "text-meta" } as const;

export function bannerClass(tone: Tone, size: keyof typeof TEXT_SIZE = "sm"): string {
  return cx("flex items-start gap-2.5 rounded-lg border px-3 py-2.5", TONE[tone].box, TONE[tone].ink, TEXT_SIZE[size]);
}

export const STATUS_INK = { muted: "text-muted", success: "text-success-text", foreground: "text-foreground" } as const;
export type StatusInk = keyof typeof STATUS_INK;

export const TABLE = {
  wrap: "overflow-x-auto rounded-xl border border-border bg-surface shadow-1",
  table: "w-full border-collapse text-left text-sm [&_tbody_tr:last-child_td]:border-b-0",
  th: "border-b border-border bg-sunken px-4 py-2.5 text-overline font-semibold uppercase text-subtle",
  td: "border-b border-border px-4 py-3 align-top",
  num: "text-right tabular-nums",
} as const;
