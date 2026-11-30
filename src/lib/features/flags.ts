// One exported function per feature switch. Each reads config/features.json dynamically on the server
// so PATCH /api/features changes take effect immediately without restarting next dev.
import { readFeaturesConfig } from "../config";
import { type FeatureDefaults } from "./defaults";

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

export const trendMode = (): FeatureConfig["trend_mode"] => readFeaturesConfig().trend_mode;
export const humanise = (): FeatureConfig["humanise"] => readFeaturesConfig().humanise;
export const carouselRender = (): FeatureConfig["carousel_render"] => readFeaturesConfig().carousel_render;
export const icons = (): FeatureConfig["icons"] => readFeaturesConfig().icons;
export const theme = (): FeatureConfig["theme"] => readFeaturesConfig().theme;
export const styling = (): FeatureConfig["styling"] => readFeaturesConfig().styling;
export const logo = (): FeatureConfig["logo"] => readFeaturesConfig().logo;
export const variants = (): FeatureConfig["variants"] => readFeaturesConfig().variants;
export const length = (): FeatureConfig["length"] => readFeaturesConfig().length;
export const performanceLoop = (): FeatureConfig["performance_loop"] => readFeaturesConfig().performance_loop;
export const linterSoftWarnings = (): FeatureConfig["linter_soft_warnings"] => readFeaturesConfig().linter_soft_warnings;
