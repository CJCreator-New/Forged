import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { FEATURE_DEFAULTS } from "../features/defaults";
import { isEnoent } from "../store/fs-utils";
import {
  FeaturesConfigSchema,
  ModelsConfigSchema,
  type FeaturesConfig,
  type ModelsConfig,
  type ModelsRoutingMap,
  type TaskModelRoute,
} from "./schemas";

export * from "./schemas";

interface StatStamp {
  mtimeMs: number;
  size: number;
  ctimeMs: number;
  ino: number;
}

type CachedResult<T> =
  | { ok: true; data: T }
  | { ok: false; message: string };

interface CacheEntry<T> {
  stamp: StatStamp;
  result: CachedResult<T>;
}

export const FEATURES_DEFAULTS_FILE = "features.json";
export const FEATURES_LOCAL_FILE = "features.local.json";

const FeaturesLocalRawSchema = z.record(z.string(), z.unknown());

const featuresCache = new Map<string, CacheEntry<FeaturesConfig>>();
const featuresLocalCache = new Map<string, CacheEntry<Record<string, unknown>>>();
const modelsCache = new Map<string, CacheEntry<ModelsConfig>>();

function toStamp(stat: fs.Stats): StatStamp {
  return {
    mtimeMs: stat.mtimeMs,
    size: stat.size,
    ctimeMs: stat.ctimeMs,
    ino: stat.ino,
  };
}

function stampMatches(a: StatStamp, b: StatStamp): boolean {
  return (
    a.mtimeMs === b.mtimeMs &&
    a.size === b.size &&
    a.ctimeMs === b.ctimeMs &&
    a.ino === b.ino
  );
}

function cloneFeatures(cfg: FeaturesConfig): FeaturesConfig {
  return {
    ...cfg,
    styling: { ...cfg.styling },
    logo: { ...cfg.logo },
    performance_loop: { ...cfg.performance_loop },
  };
}

function cloneModelsMap(tasks: ModelsRoutingMap): ModelsRoutingMap {
  const out: ModelsRoutingMap = {};
  for (const [task, route] of Object.entries(tasks)) {
    out[task] = {
      primary: route.primary,
      fallback: [...route.fallback],
    };
  }
  return out;
}

type LoadOutcome<T> =
  | { kind: "ok"; data: T; file: string }
  | { kind: "missing"; file: string }
  | { kind: "invalid"; message: string; file: string };

function loadCachedJson<T>(
  filename: string,
  cache: Map<string, CacheEntry<T>>,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
): LoadOutcome<T> {
  const file = path.resolve(process.cwd(), "config", filename);

  let stat: fs.Stats;
  try {
    stat = fs.statSync(file);
  } catch (err) {
    if (isEnoent(err)) {
      cache.delete(file);
      return { kind: "missing", file };
    }
    throw err;
  }

  const stamp = toStamp(stat);
  const existing = cache.get(file);
  if (existing && stampMatches(existing.stamp, stamp)) {
    if (existing.result.ok) {
      return { kind: "ok", data: existing.result.data, file };
    }
    return { kind: "invalid", message: existing.result.message, file };
  }

  let raw: string;
  try {
    raw = fs.readFileSync(file, "utf8");
  } catch (err) {
    if (isEnoent(err)) {
      cache.delete(file);
      return { kind: "missing", file };
    }
    throw err;
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw.replace(/^\uFEFF/, ""));
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid JSON";
    cache.set(file, { stamp, result: { ok: false, message } });
    return { kind: "invalid", message, file };
  }

  const checked = schema.safeParse(parsedJson);
  if (!checked.success) {
    const message = checked.error.message;
    cache.set(file, { stamp, result: { ok: false, message } });
    return { kind: "invalid", message, file };
  }

  cache.set(file, { stamp, result: { ok: true, data: checked.data } });
  return { kind: "ok", data: checked.data, file };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function mergeFeaturesOverlay(
  base: FeaturesConfig,
  overlay: Record<string, unknown>,
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(overlay)) {
    const baseValue = (base as Record<string, unknown>)[key];
    if (isPlainObject(baseValue) && isPlainObject(value)) {
      merged[key] = { ...baseValue, ...value };
    } else {
      merged[key] = value;
    }
  }
  return merged;
}

export function clearConfigCache(filePath?: string): void {
  if (filePath === undefined) {
    featuresCache.clear();
    featuresLocalCache.clear();
    modelsCache.clear();
    return;
  }
  const resolved = path.resolve(filePath);
  featuresCache.delete(resolved);
  featuresLocalCache.delete(resolved);
  modelsCache.delete(resolved);
}

export function readFeaturesConfig(): FeaturesConfig {
  const defaultsOutcome = loadCachedJson(FEATURES_DEFAULTS_FILE, featuresCache, FeaturesConfigSchema);
  if (defaultsOutcome.kind === "invalid") {
    throw new Error(`Invalid config/${FEATURES_DEFAULTS_FILE}: ${defaultsOutcome.message}`);
  }
  const base = defaultsOutcome.kind === "ok" ? defaultsOutcome.data : FEATURE_DEFAULTS;

  const localOutcome = loadCachedJson(FEATURES_LOCAL_FILE, featuresLocalCache, FeaturesLocalRawSchema);
  if (localOutcome.kind === "invalid") {
    throw new Error(`Invalid config/${FEATURES_LOCAL_FILE}: ${localOutcome.message}`);
  }
  if (localOutcome.kind === "missing") {
    return cloneFeatures(base);
  }

  const merged = mergeFeaturesOverlay(base, localOutcome.data);
  const checked = FeaturesConfigSchema.safeParse(merged);
  if (!checked.success) {
    throw new Error(`Invalid config/${FEATURES_LOCAL_FILE}: ${checked.error.message}`);
  }
  return cloneFeatures(checked.data);
}

export function readModelsConfig(): ModelsRoutingMap {
  const outcome = loadCachedJson("models.json", modelsCache, ModelsConfigSchema);
  if (outcome.kind === "ok") {
    return cloneModelsMap(outcome.data.tasks);
  }
  return {};
}

export function loadTaskConfig(task: string): TaskModelRoute {
  const outcome = loadCachedJson("models.json", modelsCache, ModelsConfigSchema);
  if (outcome.kind === "missing") {
    throw new Error(`Models config not found: ${outcome.file}`);
  }
  if (outcome.kind === "invalid") {
    throw new Error(`Invalid config/models.json: ${outcome.message}`);
  }
  const route = outcome.data.tasks[task];
  if (!route) {
    throw new Error(`No model configured for task "${task}"`);
  }
  return {
    primary: route.primary,
    fallback: [...route.fallback],
  };
}
