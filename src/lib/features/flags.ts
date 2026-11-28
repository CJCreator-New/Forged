// One exported function per feature switch. Each reads config/features.json dynamically on the server
// so PATCH /api/features changes take effect immediately without restarting next dev.
import fs from "node:fs";
import path from "node:path";
import { FEATURE_DEFAULTS, type FeatureDefaults } from "./defaults";

type Widen<T> = T extends string
  ? string
  : T extends number
    ? number
    : T extends boolean
      ? boolean
      : T extends object
        ? { -readonly [K in keyof T]: Widen<T[K]> }
        : T;

export type FeatureConfig = Widen<FeatureDefaults>;

function defaultConfig(): FeatureConfig {
  return {
    ...FEATURE_DEFAULTS,
    styling: { ...FEATURE_DEFAULTS.styling },
    logo: { ...FEATURE_DEFAULTS.logo },
    performance_loop: { ...FEATURE_DEFAULTS.performance_loop },
  };
}

function readFeatures(): FeatureConfig {
  const file = path.join(process.cwd(), "config", "features.json");
  let raw: Partial<FeatureConfig>;
  try {
    raw = JSON.parse(fs.readFileSync(file, "utf8")) as Partial<FeatureConfig>;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return defaultConfig();
    throw err;
  }
  return {
    ...FEATURE_DEFAULTS,
    ...raw,
    styling: { ...FEATURE_DEFAULTS.styling, ...(raw.styling ?? {}) },
    logo: { ...FEATURE_DEFAULTS.logo, ...(raw.logo ?? {}) },
    performance_loop: { ...FEATURE_DEFAULTS.performance_loop, ...(raw.performance_loop ?? {}) },
  };
}

export const trendMode = (): FeatureConfig["trend_mode"] => readFeatures().trend_mode;
export const humanise = (): FeatureConfig["humanise"] => readFeatures().humanise;
export const carouselRender = (): FeatureConfig["carousel_render"] => readFeatures().carousel_render;
export const icons = (): FeatureConfig["icons"] => readFeatures().icons;
export const theme = (): FeatureConfig["theme"] => readFeatures().theme;
export const styling = (): FeatureConfig["styling"] => readFeatures().styling;
export const logo = (): FeatureConfig["logo"] => readFeatures().logo;
export const variants = (): FeatureConfig["variants"] => readFeatures().variants;
export const length = (): FeatureConfig["length"] => readFeatures().length;
export const performanceLoop = (): FeatureConfig["performance_loop"] => readFeatures().performance_loop;
export const linterSoftWarnings = (): FeatureConfig["linter_soft_warnings"] => readFeatures().linter_soft_warnings;
