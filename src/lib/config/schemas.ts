import { z } from "zod";
import { CARDS, CORNERS, PADDINGS, THEME_NAMES } from "../deck";
import { FEATURE_DEFAULTS } from "../features/defaults";

export const LOGO_CORNERS = ["top-left", "top-right", "bottom-left", "bottom-right"] as const;
export const LOGO_SIZES = ["small", "medium", "large"] as const;
export const LENGTH_TIERS = ["short", "medium", "long"] as const;

export const StylingConfigSchema = z.object({
  corner: z.enum(CORNERS).default(FEATURE_DEFAULTS.styling.corner),
  card: z.enum(CARDS).default(FEATURE_DEFAULTS.styling.card),
  padding: z.enum(PADDINGS).default(FEATURE_DEFAULTS.styling.padding),
});

export const LogoConfigSchema = z.object({
  enabled: z.boolean().default(FEATURE_DEFAULTS.logo.enabled),
  corner: z.enum(LOGO_CORNERS).default(FEATURE_DEFAULTS.logo.corner),
  size: z.enum(LOGO_SIZES).default(FEATURE_DEFAULTS.logo.size),
  opacity: z.number().finite().min(0.6).max(1).default(FEATURE_DEFAULTS.logo.opacity),
  all_slides: z.boolean().default(FEATURE_DEFAULTS.logo.all_slides),
});

export const PerformanceLoopConfigSchema = z.object({
  enabled: z.boolean().default(FEATURE_DEFAULTS.performance_loop.enabled),
  min_posts: z.number().int().min(1).default(FEATURE_DEFAULTS.performance_loop.min_posts),
  min_group: z.number().int().min(1).default(FEATURE_DEFAULTS.performance_loop.min_group),
});

export const FeaturesConfigSchema = z.object({
  trend_mode: z.boolean().default(FEATURE_DEFAULTS.trend_mode),
  humanise: z.boolean().default(FEATURE_DEFAULTS.humanise),
  carousel_render: z.boolean().default(FEATURE_DEFAULTS.carousel_render),
  icons: z.boolean().default(FEATURE_DEFAULTS.icons),
  theme: z.enum(THEME_NAMES).default(FEATURE_DEFAULTS.theme),
  styling: StylingConfigSchema.default({ ...FEATURE_DEFAULTS.styling }),
  logo: LogoConfigSchema.default({ ...FEATURE_DEFAULTS.logo }),
  variants: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(FEATURE_DEFAULTS.variants),
  length: z.enum(LENGTH_TIERS).default(FEATURE_DEFAULTS.length),
  performance_loop: PerformanceLoopConfigSchema.default({ ...FEATURE_DEFAULTS.performance_loop }),
  linter_soft_warnings: z.boolean().default(FEATURE_DEFAULTS.linter_soft_warnings),
});

export type FeaturesConfig = z.infer<typeof FeaturesConfigSchema>;

export const TaskModelRouteSchema = z.object({
  primary: z.string().min(1),
  fallback: z.array(z.string().min(1)).default([]),
});

export const ModelsConfigSchema = z.object({
  tasks: z.record(z.string(), TaskModelRouteSchema),
});

export type TaskModelRoute = z.infer<typeof TaskModelRouteSchema>;
export type ModelsRoutingMap = Record<string, TaskModelRoute>;
export type ModelsConfig = z.infer<typeof ModelsConfigSchema>;
