import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FEATURE_DEFAULTS } from "../features/defaults";
import {
  FeaturesConfigSchema,
  ModelsConfigSchema,
  clearConfigCache,
  loadTaskConfig,
  readFeaturesConfig,
  readModelsConfig,
} from "./index";

let tmpDirs: string[] = [];

function makeTempConfigDir(): {
  root: string;
  configDir: string;
  featuresFile: string;
  featuresLocalFile: string;
  modelsFile: string;
} {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "postline-config-"));
  tmpDirs.push(root);
  const configDir = path.join(root, "config");
  fs.mkdirSync(configDir, { recursive: true });
  return {
    root,
    configDir,
    featuresFile: path.join(configDir, "features.json"),
    featuresLocalFile: path.join(configDir, "features.local.json"),
    modelsFile: path.join(configDir, "models.json"),
  };
}

beforeEach(() => {
  clearConfigCache();
  tmpDirs = [];
});

afterEach(() => {
  clearConfigCache();
  vi.restoreAllMocks();
  for (const dir of tmpDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("config schemas", () => {
  it("FeaturesConfigSchema applies defaults for partial configs and rejects invalid values", () => {
    const partial = FeaturesConfigSchema.parse({
      trend_mode: true,
      styling: { corner: "square" },
    });
    expect(partial).toEqual({
      ...FEATURE_DEFAULTS,
      trend_mode: true,
      styling: { ...FEATURE_DEFAULTS.styling, corner: "square" },
    });

    expect(FeaturesConfigSchema.safeParse({ variants: 4 }).success).toBe(false);
    expect(FeaturesConfigSchema.safeParse({ variants: 2.5 }).success).toBe(false);
    expect(FeaturesConfigSchema.safeParse({ logo: { opacity: 0.5 } }).success).toBe(false);
    expect(FeaturesConfigSchema.safeParse({ logo: { opacity: 1.1 } }).success).toBe(false);
    expect(FeaturesConfigSchema.safeParse({ performance_loop: { min_posts: 0 } }).success).toBe(false);
    expect(FeaturesConfigSchema.safeParse({ theme: "neon" }).success).toBe(false);
  });

  it("ModelsConfigSchema defaults fallback to [] and rejects empty primary", () => {
    const parsed = ModelsConfigSchema.parse({
      tasks: {
        ideas: { primary: "openrouter:model-a" },
      },
    });
    expect(parsed.tasks.ideas).toEqual({ primary: "openrouter:model-a", fallback: [] });
    expect(ModelsConfigSchema.safeParse({ tasks: { ideas: { primary: "" } } }).success).toBe(false);
  });
});

describe("readFeaturesConfig caching & fallbacks", () => {
  it("hits the in-memory mtime cache across repeated reads", () => {
    const { root, featuresFile } = makeTempConfigDir();
    fs.writeFileSync(featuresFile, JSON.stringify(FEATURE_DEFAULTS, null, 2), "utf8");
    vi.spyOn(process, "cwd").mockReturnValue(root);
    const readSpy = vi.spyOn(fs, "readFileSync");

    const first = readFeaturesConfig();
    const second = readFeaturesConfig();
    const third = readFeaturesConfig();

    expect(first).toEqual(FEATURE_DEFAULTS);
    expect(second).toEqual(FEATURE_DEFAULTS);
    expect(third).toEqual(FEATURE_DEFAULTS);
    expect(readSpy).toHaveBeenCalledTimes(1);
  });

  it("invalidates cache on rapid overwrite with different size", () => {
    const { root, featuresFile } = makeTempConfigDir();
    fs.writeFileSync(featuresFile, JSON.stringify({ ...FEATURE_DEFAULTS, trend_mode: false }, null, 2), "utf8");
    vi.spyOn(process, "cwd").mockReturnValue(root);

    expect(readFeaturesConfig().trend_mode).toBe(false);

    fs.writeFileSync(featuresFile, JSON.stringify({ ...FEATURE_DEFAULTS, trend_mode: true }), "utf8");
    expect(readFeaturesConfig().trend_mode).toBe(true);
  });

  it("invalidates cache on same-size atomic rename via inode change", () => {
    const { root, configDir, featuresFile } = makeTempConfigDir();
    const compactFalse = JSON.stringify({ ...FEATURE_DEFAULTS, variants: 1 });
    const compactTrue = JSON.stringify({ ...FEATURE_DEFAULTS, variants: 3 });
    expect(compactFalse.length).toBe(compactTrue.length);

    fs.writeFileSync(featuresFile, compactFalse, "utf8");
    vi.spyOn(process, "cwd").mockReturnValue(root);
    expect(readFeaturesConfig().variants).toBe(1);

    const tmpFile = path.join(configDir, "features.json.tmp");
    fs.writeFileSync(tmpFile, compactTrue, "utf8");
    fs.renameSync(tmpFile, featuresFile);
    expect(readFeaturesConfig().variants).toBe(3);
  });

  it("invalidates cache via clearConfigCache on same-size in-place overwrite", () => {
    const { root, featuresFile } = makeTempConfigDir();
    const v1 = JSON.stringify({ ...FEATURE_DEFAULTS, variants: 1 });
    const v2 = JSON.stringify({ ...FEATURE_DEFAULTS, variants: 2 });
    expect(v1.length).toBe(v2.length);

    fs.writeFileSync(featuresFile, v1, "utf8");
    vi.spyOn(process, "cwd").mockReturnValue(root);
    expect(readFeaturesConfig().variants).toBe(1);

    fs.writeFileSync(featuresFile, v2, "utf8");
    clearConfigCache(featuresFile);
    expect(readFeaturesConfig().variants).toBe(2);
  });

  it("isolates caches across process.cwd() switches", () => {
    const dirA = makeTempConfigDir();
    const dirB = makeTempConfigDir();
    fs.writeFileSync(dirA.featuresFile, JSON.stringify({ ...FEATURE_DEFAULTS, variants: 1 }), "utf8");
    fs.writeFileSync(dirB.featuresFile, JSON.stringify({ ...FEATURE_DEFAULTS, variants: 3 }), "utf8");

    const cwdSpy = vi.spyOn(process, "cwd").mockReturnValue(dirA.root);
    expect(readFeaturesConfig().variants).toBe(1);

    cwdSpy.mockReturnValue(dirB.root);
    expect(readFeaturesConfig().variants).toBe(3);

    cwdSpy.mockReturnValue(dirA.root);
    expect(readFeaturesConfig().variants).toBe(1);
  });

  it("returns deep-cloned objects so caller mutations cannot poison cache", () => {
    const { root, featuresFile } = makeTempConfigDir();
    fs.writeFileSync(featuresFile, JSON.stringify(FEATURE_DEFAULTS), "utf8");
    vi.spyOn(process, "cwd").mockReturnValue(root);

    const cfg = readFeaturesConfig();
    cfg.styling.corner = "square";
    cfg.logo.enabled = true;
    cfg.performance_loop.min_posts = 999;

    const next = readFeaturesConfig();
    expect(next.styling.corner).toBe("rounded");
    expect(next.logo.enabled).toBe(false);
    expect(next.performance_loop.min_posts).toBe(20);
  });

  it("falls back to FEATURE_DEFAULTS on ENOENT and deletion after warm cache, and throws on invalid JSON or schema", () => {
    const { root, featuresFile } = makeTempConfigDir();
    vi.spyOn(process, "cwd").mockReturnValue(root);

    expect(readFeaturesConfig()).toEqual(FEATURE_DEFAULTS);

    fs.writeFileSync(featuresFile, JSON.stringify({ ...FEATURE_DEFAULTS, trend_mode: true }), "utf8");
    expect(readFeaturesConfig().trend_mode).toBe(true);

    fs.unlinkSync(featuresFile);
    expect(readFeaturesConfig()).toEqual(FEATURE_DEFAULTS);

    fs.writeFileSync(featuresFile, "{not-valid-json", "utf8");
    expect(() => readFeaturesConfig()).toThrow(/Invalid config\/features\.json/);

    fs.writeFileSync(featuresFile, JSON.stringify({ variants: 99 }), "utf8");
    expect(() => readFeaturesConfig()).toThrow(/Invalid config\/features\.json/);
  });

  it("overlays config/features.local.json on top of config/features.json including nested objects", () => {
    const { root, featuresFile, featuresLocalFile } = makeTempConfigDir();
    vi.spyOn(process, "cwd").mockReturnValue(root);

    fs.writeFileSync(
      featuresFile,
      JSON.stringify({ ...FEATURE_DEFAULTS, variants: 3, logo: { ...FEATURE_DEFAULTS.logo, size: "large" } }),
      "utf8",
    );
    fs.writeFileSync(
      featuresLocalFile,
      JSON.stringify({ trend_mode: true, logo: { enabled: true, opacity: 0.8 } }),
      "utf8",
    );

    expect(readFeaturesConfig()).toEqual({
      ...FEATURE_DEFAULTS,
      trend_mode: true,
      variants: 3,
      logo: { ...FEATURE_DEFAULTS.logo, enabled: true, size: "large", opacity: 0.8 },
    });

    fs.unlinkSync(featuresLocalFile);
    expect(readFeaturesConfig().trend_mode).toBe(false);
    expect(readFeaturesConfig().variants).toBe(3);
  });

  it("throws explicit errors when config/features.local.json has invalid JSON, non-object JSON, or invalid schema", () => {
    const { root, featuresFile, featuresLocalFile } = makeTempConfigDir();
    vi.spyOn(process, "cwd").mockReturnValue(root);
    fs.writeFileSync(featuresFile, JSON.stringify(FEATURE_DEFAULTS), "utf8");

    fs.writeFileSync(featuresLocalFile, "{not-valid-json", "utf8");
    expect(() => readFeaturesConfig()).toThrow(/Invalid config\/features\.local\.json/);

    fs.writeFileSync(featuresLocalFile, JSON.stringify(["array"]), "utf8");
    expect(() => readFeaturesConfig()).toThrow(/Invalid config\/features\.local\.json/);

    fs.writeFileSync(featuresLocalFile, JSON.stringify({ variants: 99 }), "utf8");
    expect(() => readFeaturesConfig()).toThrow(/Invalid config\/features\.local\.json/);

    fs.writeFileSync(featuresLocalFile, `\uFEFF${JSON.stringify({ trend_mode: true })}`, "utf8");
    expect(readFeaturesConfig().trend_mode).toBe(true);
  });

  it("rethrows non-ENOENT I/O errors from statSync", () => {
    const { root } = makeTempConfigDir();
    vi.spyOn(process, "cwd").mockReturnValue(root);
    const err = Object.assign(new Error("permission denied"), { code: "EACCES" });
    vi.spyOn(fs, "statSync").mockImplementation(() => {
      throw err;
    });

    expect(() => readFeaturesConfig()).toThrow("permission denied");
  });
});

describe("readModelsConfig & loadTaskConfig", () => {
  it("caches reads and returns deep-cloned routes with omitted fallback defaulted to []", () => {
    const { root, modelsFile } = makeTempConfigDir();
    fs.writeFileSync(
      modelsFile,
      JSON.stringify({
        tasks: {
          ideas: { primary: "openrouter:model-a", fallback: ["openrouter:model-b"] },
          adapt: { primary: "openrouter:model-c" },
        },
      }),
      "utf8",
    );
    vi.spyOn(process, "cwd").mockReturnValue(root);
    const readSpy = vi.spyOn(fs, "readFileSync");

    const map1 = readModelsConfig();
    map1.ideas.fallback.push("mutated");
    const map2 = readModelsConfig();
    const task = loadTaskConfig("adapt");
    task.fallback.push("mutated-task");
    const task2 = loadTaskConfig("adapt");

    expect(map2.ideas).toEqual({ primary: "openrouter:model-a", fallback: ["openrouter:model-b"] });
    expect(task2).toEqual({ primary: "openrouter:model-c", fallback: [] });
    expect(readSpy).toHaveBeenCalledTimes(1);
  });

  it("returns {} in readModelsConfig and throws descriptive errors in loadTaskConfig on missing/invalid/missing-task", () => {
    const { root, modelsFile } = makeTempConfigDir();
    vi.spyOn(process, "cwd").mockReturnValue(root);

    expect(readModelsConfig()).toEqual({});
    expect(() => loadTaskConfig("ideas")).toThrow(/Models config not found/);

    fs.writeFileSync(modelsFile, "{bad-json", "utf8");
    expect(readModelsConfig()).toEqual({});
    expect(() => loadTaskConfig("ideas")).toThrow(/Invalid config\/models\.json/);

    fs.writeFileSync(modelsFile, JSON.stringify({ tasks: { ideas: { primary: "" } } }), "utf8");
    expect(readModelsConfig()).toEqual({});
    expect(() => loadTaskConfig("ideas")).toThrow(/Invalid config\/models\.json/);

    fs.writeFileSync(
      modelsFile,
      JSON.stringify({ tasks: { ideas: { primary: "openrouter:model-a" } } }),
      "utf8",
    );
    expect(readModelsConfig()).toEqual({
      ideas: { primary: "openrouter:model-a", fallback: [] },
    });
    expect(() => loadTaskConfig("missing_task")).toThrow('No model configured for task "missing_task"');
  });

  it("reads config files saved with a UTF-8 byte order mark", () => {
    const { root, featuresFile, modelsFile } = makeTempConfigDir();
    vi.spyOn(process, "cwd").mockReturnValue(root);
    fs.writeFileSync(featuresFile, `\uFEFF${JSON.stringify({ trend_mode: true })}`, "utf8");
    fs.writeFileSync(modelsFile, `\uFEFF${JSON.stringify({ tasks: { ideas: { primary: "p:m" } } })}`, "utf8");
    expect(readFeaturesConfig().trend_mode).toBe(true);
    expect(loadTaskConfig("ideas")).toEqual({ primary: "p:m", fallback: [] });
  });
});

