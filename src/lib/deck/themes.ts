export const THEME_NAMES = ["clean-light", "dark-tech", "warm-paper"] as const;
export type ThemeName = (typeof THEME_NAMES)[number];

export interface Colors {
  bg: string;
  text: string;
  accent: string;
  muted: string;
}

export const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export const THEMES: Record<ThemeName, Colors> = {
  "clean-light": { bg: "#ffffff", text: "#111111", accent: "#2563eb", muted: "#6b7280" },
  "dark-tech": { bg: "#0b1220", text: "#f5f7fa", accent: "#4fd1c5", muted: "#8a94a6" },
  "warm-paper": { bg: "#f7f1e3", text: "#2b2118", accent: "#c2410c", muted: "#7c6f5e" },
};

export const DEFAULT_THEME: ThemeName = "clean-light";

export function getTheme(name: ThemeName): Colors {
  const theme = THEMES[name];
  if (!theme) {
    throw new Error(`Unknown theme "${String(name)}". Use one of: ${THEME_NAMES.join(", ")}.`);
  }
  return { ...theme };
}

export function resolveColors(theme: ThemeName, overrides: Partial<Colors> = {}): Colors {
  const base = getTheme(theme);
  for (const key of Object.keys(base) as (keyof Colors)[]) {
    const value = overrides[key];
    if (value === undefined) continue;
    if (!HEX_RE.test(value)) {
      throw new Error(`Colour "${key}" must be a hex value like #1a2b3c, got "${value}".`);
    }
    base[key] = value;
  }
  return base;
}
