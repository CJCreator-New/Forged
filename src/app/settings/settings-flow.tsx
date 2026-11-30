"use client";

import { useEffect, useState } from "react";

type ThemeId = "clean-light" | "dark-tech" | "warm-paper";
type Corner = "square" | "rounded" | "very-rounded";
type CardStyle = "flat" | "outlined" | "shadow";
type PaddingSize = "small" | "medium" | "large";
type LogoCorner = "top-left" | "top-right" | "bottom-left" | "bottom-right";
type LogoSize = "small" | "medium" | "large";
type VariantsCount = 1 | 2 | 3;
type LengthTier = "short" | "medium" | "long";

interface StylingState {
  corner: Corner;
  card: CardStyle;
  padding: PaddingSize;
}

interface LogoState {
  enabled: boolean;
  corner: LogoCorner;
  size: LogoSize;
  opacity: number;
  all_slides: boolean;
}

interface PerformanceLoopState {
  enabled: boolean;
  min_posts: number;
  min_group: number;
}

interface FeatureState {
  trend_mode: boolean;
  humanise: boolean;
  carousel_render: boolean;
  icons: boolean;
  linter_soft_warnings: boolean;
  theme: ThemeId;
  styling: StylingState;
  logo: LogoState;
  variants: VariantsCount;
  length: LengthTier;
  performance_loop: PerformanceLoopState;
}

interface SwitchRow {
  key: string;
  defaultValue: unknown;
  currentValue: unknown;
}

interface SettingsKeys {
  openrouter: boolean;
  anthropic: boolean;
  openai: boolean;
  tavily: boolean;
  firecrawl: boolean;
}

interface ModelRoute {
  primary: string;
  fallback: string[];
}

interface SearchCalls {
  tavily: number;
  firecrawl: number;
  total: number;
}

interface SettingsData {
  keys: SettingsKeys;
  models: Record<string, ModelRoute>;
  searchCalls: SearchCalls;
}

const DEFAULT_FEATURES: FeatureState = {
  trend_mode: false,
  humanise: true,
  carousel_render: false,
  icons: false,
  linter_soft_warnings: true,
  theme: "clean-light",
  styling: { corner: "rounded", card: "flat", padding: "medium" },
  logo: { enabled: false, corner: "top-right", size: "small", opacity: 1, all_slides: false },
  variants: 2,
  length: "medium",
  performance_loop: { enabled: true, min_posts: 20, min_group: 3 },
};

const BOOLEAN_SWITCHES: {
  key: "trend_mode" | "humanise" | "carousel_render" | "icons" | "linter_soft_warnings";
  label: string;
  description: string;
}[] = [
  {
    key: "trend_mode",
    label: "Trend mode",
    description: "Search live web sources via Tavily/Firecrawl before generating daily ideas.",
  },
  {
    key: "humanise",
    label: "Humanise",
    description: "Run the rewrite pass to strip stiff phrasing while preserving numbers.",
  },
  {
    key: "carousel_render",
    label: "Carousel rendering",
    description: "Allow generating slide decks and rendering PNG/PDF assets in Chromium.",
  },
  {
    key: "icons",
    label: "Icons",
    description: "Include Lucide icons inside rendered carousel slides.",
  },
  {
    key: "linter_soft_warnings",
    label: "Linter soft warnings",
    description: "Show non-blocking style warnings (AI tells, hook length, hashtags, unsourced numbers).",
  },
];

const THEMES: { id: ThemeId; label: string; swatch: [string, string, string] }[] = [
  { id: "clean-light", label: "Clean light", swatch: ["#ffffff", "#111111", "#2563eb"] },
  { id: "dark-tech", label: "Dark tech", swatch: ["#0b1220", "#f5f7fa", "#4fd1c5"] },
  { id: "warm-paper", label: "Warm paper", swatch: ["#f7f1e3", "#2b2118", "#c2410c"] },
];

const CORNERS: { id: Corner; label: string }[] = [
  { id: "square", label: "Square" },
  { id: "rounded", label: "Rounded" },
  { id: "very-rounded", label: "Very rounded" },
];

const CARDS: { id: CardStyle; label: string }[] = [
  { id: "flat", label: "Flat" },
  { id: "outlined", label: "Outlined" },
  { id: "shadow", label: "Shadow" },
];

const PADDINGS: { id: PaddingSize; label: string }[] = [
  { id: "small", label: "Small" },
  { id: "medium", label: "Medium" },
  { id: "large", label: "Large" },
];

const LOGO_CORNERS: { id: LogoCorner; label: string }[] = [
  { id: "top-left", label: "Top left" },
  { id: "top-right", label: "Top right" },
  { id: "bottom-left", label: "Bottom left" },
  { id: "bottom-right", label: "Bottom right" },
];

const LOGO_SIZES: { id: LogoSize; label: string }[] = [
  { id: "small", label: "Small" },
  { id: "medium", label: "Medium" },
  { id: "large", label: "Large" },
];

const VARIANTS_OPTIONS: { value: VariantsCount; label: string }[] = [
  { value: 1, label: "1 (Off)" },
  { value: 2, label: "2" },
  { value: 3, label: "3" },
];

const LENGTH_OPTIONS: { value: LengthTier; label: string }[] = [
  { value: "short", label: "Short" },
  { value: "medium", label: "Medium" },
  { value: "long", label: "Long" },
];

const KEY_LABELS: { field: keyof SettingsKeys; envName: string; purpose: string }[] = [
  { field: "openrouter", envName: "OPENROUTER_API_KEY", purpose: "Primary & fallback LLM gateway" },
  { field: "anthropic", envName: "ANTHROPIC_API_KEY", purpose: "Optional Anthropic adapter" },
  { field: "openai", envName: "OPENAI_API_KEY", purpose: "Optional OpenAI adapter" },
  { field: "tavily", envName: "TAVILY_API_KEY", purpose: "Trend Mode web search" },
  { field: "firecrawl", envName: "FIRECRAWL_API_KEY", purpose: "Optional Trend Mode page scraping" },
];

const TASK_ORDER = ["ideas", "pillar", "adapt", "slides", "humanise", "variants"];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function asTheme(v: unknown, fallback: ThemeId): ThemeId {
  return v === "clean-light" || v === "dark-tech" || v === "warm-paper" ? v : fallback;
}

function asCorner(v: unknown, fallback: Corner): Corner {
  return v === "square" || v === "rounded" || v === "very-rounded" ? v : fallback;
}

function asCard(v: unknown, fallback: CardStyle): CardStyle {
  return v === "flat" || v === "outlined" || v === "shadow" ? v : fallback;
}

function asPadding(v: unknown, fallback: PaddingSize): PaddingSize {
  return v === "small" || v === "medium" || v === "large" ? v : fallback;
}

function asLogoCorner(v: unknown, fallback: LogoCorner): LogoCorner {
  return v === "top-left" || v === "top-right" || v === "bottom-left" || v === "bottom-right" ? v : fallback;
}

function asLogoSize(v: unknown, fallback: LogoSize): LogoSize {
  return v === "small" || v === "medium" || v === "large" ? v : fallback;
}

function asVariants(v: unknown, fallback: VariantsCount): VariantsCount {
  return v === 1 || v === 2 || v === 3 ? v : fallback;
}

function asLength(v: unknown, fallback: LengthTier): LengthTier {
  return v === "short" || v === "medium" || v === "long" ? v : fallback;
}

function asPositiveInt(v: unknown, fallback: number): number {
  return typeof v === "number" && Number.isInteger(v) && v >= 1 ? v : fallback;
}

function asOpacity(v: unknown, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0.6 && v <= 1 ? Math.round(v * 100) / 100 : fallback;
}

function extractFeatureState(rows: SwitchRow[], which: "currentValue" | "defaultValue"): FeatureState {
  const byKey = new Map<string, unknown>();
  for (const row of rows) {
    byKey.set(row.key, row[which]);
  }
  const stylingRaw = isRecord(byKey.get("styling")) ? (byKey.get("styling") as Record<string, unknown>) : {};
  const logoRaw = isRecord(byKey.get("logo")) ? (byKey.get("logo") as Record<string, unknown>) : {};
  const perfRaw = isRecord(byKey.get("performance_loop")) ? (byKey.get("performance_loop") as Record<string, unknown>) : {};

  return {
    trend_mode: typeof byKey.get("trend_mode") === "boolean" ? (byKey.get("trend_mode") as boolean) : DEFAULT_FEATURES.trend_mode,
    humanise: typeof byKey.get("humanise") === "boolean" ? (byKey.get("humanise") as boolean) : DEFAULT_FEATURES.humanise,
    carousel_render:
      typeof byKey.get("carousel_render") === "boolean"
        ? (byKey.get("carousel_render") as boolean)
        : DEFAULT_FEATURES.carousel_render,
    icons: typeof byKey.get("icons") === "boolean" ? (byKey.get("icons") as boolean) : DEFAULT_FEATURES.icons,
    linter_soft_warnings:
      typeof byKey.get("linter_soft_warnings") === "boolean"
        ? (byKey.get("linter_soft_warnings") as boolean)
        : DEFAULT_FEATURES.linter_soft_warnings,
    theme: asTheme(byKey.get("theme"), DEFAULT_FEATURES.theme),
    styling: {
      corner: asCorner(stylingRaw.corner, DEFAULT_FEATURES.styling.corner),
      card: asCard(stylingRaw.card, DEFAULT_FEATURES.styling.card),
      padding: asPadding(stylingRaw.padding, DEFAULT_FEATURES.styling.padding),
    },
    logo: {
      enabled: typeof logoRaw.enabled === "boolean" ? logoRaw.enabled : DEFAULT_FEATURES.logo.enabled,
      corner: asLogoCorner(logoRaw.corner, DEFAULT_FEATURES.logo.corner),
      size: asLogoSize(logoRaw.size, DEFAULT_FEATURES.logo.size),
      opacity: asOpacity(logoRaw.opacity, DEFAULT_FEATURES.logo.opacity),
      all_slides: typeof logoRaw.all_slides === "boolean" ? logoRaw.all_slides : DEFAULT_FEATURES.logo.all_slides,
    },
    variants: asVariants(byKey.get("variants"), DEFAULT_FEATURES.variants),
    length: asLength(byKey.get("length"), DEFAULT_FEATURES.length),
    performance_loop: {
      enabled: typeof perfRaw.enabled === "boolean" ? perfRaw.enabled : DEFAULT_FEATURES.performance_loop.enabled,
      min_posts: asPositiveInt(perfRaw.min_posts, DEFAULT_FEATURES.performance_loop.min_posts),
      min_group: asPositiveInt(perfRaw.min_group, DEFAULT_FEATURES.performance_loop.min_group),
    },
  };
}

function formatBool(v: boolean): string {
  return v ? "On" : "Off";
}

function errMessage(data: unknown, fallback: string): string {
  if (isRecord(data)) {
    if (typeof data.error === "string") return data.error;
    if (typeof data.message === "string") return data.message;
  }
  return fallback;
}

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface";

export default function SettingsFlow() {
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  const [defaults, setDefaults] = useState<FeatureState>(DEFAULT_FEATURES);
  const [saved, setSaved] = useState<FeatureState>(DEFAULT_FEATURES);
  const [form, setForm] = useState<FeatureState>(DEFAULT_FEATURES);

  // Keep numeric inputs editable as strings while typing, validated cleanly on submit
  const [minPostsInput, setMinPostsInput] = useState(String(DEFAULT_FEATURES.performance_loop.min_posts));
  const [minGroupInput, setMinGroupInput] = useState(String(DEFAULT_FEATURES.performance_loop.min_group));

  const [settings, setSettings] = useState<SettingsData>({
    keys: { openrouter: false, anthropic: false, openai: false, tavily: false, firecrawl: false },
    models: {},
    searchCalls: { tavily: 0, firecrawl: 0, total: 0 },
  });

  function applyLoadedFeatures(rows: SwitchRow[]) {
    const defState = extractFeatureState(rows, "defaultValue");
    const curState = extractFeatureState(rows, "currentValue");
    setDefaults(defState);
    setSaved(curState);
    setForm(curState);
    setMinPostsInput(String(curState.performance_loop.min_posts));
    setMinGroupInput(String(curState.performance_loop.min_group));
  }

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [featRes, setRes] = await Promise.all([fetch("/api/features"), fetch("/api/settings")]);
        const featJson: unknown = await featRes.json().catch(() => null);
        const setJson: unknown = await setRes.json().catch(() => null);

        if (cancelled) return;

        if (!featRes.ok || !Array.isArray(featJson)) {
          setError(errMessage(featJson, "Could not load feature switches."));
        } else {
          applyLoadedFeatures(featJson as SwitchRow[]);
        }

        if (!setRes.ok || !isRecord(setJson)) {
          setError((prev) => prev || errMessage(setJson, "Could not load settings details."));
        } else {
          const rawKeys = isRecord(setJson.keys) ? setJson.keys : {};
          const rawModels = isRecord(setJson.models) ? setJson.models : {};
          const rawCalls = isRecord(setJson.searchCalls) ? setJson.searchCalls : {};

          const parsedModels: Record<string, ModelRoute> = {};
          for (const [task, route] of Object.entries(rawModels)) {
            if (!isRecord(route)) continue;
            parsedModels[task] = {
              primary: typeof route.primary === "string" ? route.primary : "",
              fallback: Array.isArray(route.fallback)
                ? route.fallback.filter((item): item is string => typeof item === "string")
                : [],
            };
          }

          setSettings({
            keys: {
              openrouter: rawKeys.openrouter === true,
              anthropic: rawKeys.anthropic === true,
              openai: rawKeys.openai === true,
              tavily: rawKeys.tavily === true,
              firecrawl: rawKeys.firecrawl === true,
            },
            models: parsedModels,
            searchCalls: {
              tavily: typeof rawCalls.tavily === "number" ? rawCalls.tavily : 0,
              firecrawl: typeof rawCalls.firecrawl === "number" ? rawCalls.firecrawl : 0,
              total: typeof rawCalls.total === "number" ? rawCalls.total : 0,
            },
          });
        }
      } catch {
        if (!cancelled) {
          setError("Could not reach the app. Is it still running?");
        }
      } finally {
        if (!cancelled) {
          setLoaded(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  async function persistFeatures(payload: FeatureState, successMessage: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    setStatus("");

    try {
      const res = await fetch("/api/features", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        setError(errMessage(json, "Could not save settings."));
        return;
      }

      const refreshRes = await fetch("/api/features");
      const refreshJson: unknown = await refreshRes.json().catch(() => null);
      if (refreshRes.ok && Array.isArray(refreshJson)) {
        applyLoadedFeatures(refreshJson as SwitchRow[]);
      } else {
        setSaved(payload);
        setForm(payload);
        setMinPostsInput(String(payload.performance_loop.min_posts));
        setMinGroupInput(String(payload.performance_loop.min_group));
      }
      setStatus(successMessage);
    } catch {
      setError("Could not reach the app. Is it still running?");
    } finally {
      setBusy(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const minPosts = Number(minPostsInput);
    const minGroup = Number(minGroupInput);

    if (!Number.isInteger(minPosts) || minPosts < 1) {
      setError("Performance loop min_posts must be an integer of at least 1.");
      return;
    }
    if (!Number.isInteger(minGroup) || minGroup < 1) {
      setError("Performance loop min_group must be an integer of at least 1.");
      return;
    }
    const opacity = Math.round(form.logo.opacity * 100) / 100;
    if (!Number.isFinite(opacity) || opacity < 0.6 || opacity > 1) {
      setError("Logo opacity must be a number between 0.6 and 1.0.");
      return;
    }

    const payload: FeatureState = {
      ...form,
      logo: {
        ...form.logo,
        opacity,
      },
      performance_loop: {
        enabled: form.performance_loop.enabled,
        min_posts: minPosts,
        min_group: minGroup,
      },
    };

    await persistFeatures(payload, "Saved settings to config/features.json.");
  }

  async function handleResetDefaults() {
    await persistFeatures(defaults, "Reset all switches to default values.");
  }

  const orderedModelTasks = [
    ...TASK_ORDER.filter((t) => t in settings.models),
    ...Object.keys(settings.models).filter((t) => !TASK_ORDER.includes(t)),
  ];

  const cardSurface = "rounded-xl border border-border bg-surface p-4";
  const inputSurface = `mt-1 min-h-[38px] w-full rounded-lg border border-border-strong bg-background px-3 py-1.5 text-sm text-foreground ${focusRing}`;
  const btnPrimary = `min-h-[40px] rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`;
  const btnSecondary = `min-h-[40px] rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm font-medium text-foreground transition-colors hover:border-accent/60 hover:bg-surface-elevated disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`;

  return (
    <div className="mt-6 flex flex-col gap-8">
      <div role="alert" aria-live="assertive">
        {error && (
          <p className="rounded-lg border border-danger-border bg-danger-bg px-4 py-3 text-sm text-danger-text">{error}</p>
        )}
      </div>

      {!loaded && (
        <p role="status" className="text-sm text-muted">
          Loading settings...
        </p>
      )}

      <form onSubmit={handleSave} className="flex flex-col gap-6">
        <section aria-labelledby="switches-heading" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="switches-heading" className="text-lg font-semibold text-foreground">
              1. Feature switches
            </h2>
            <span className="font-mono text-xs text-muted">Saved in config/features.json</span>
          </div>

          <div className="flex flex-col gap-3">
            {BOOLEAN_SWITCHES.map(({ key, label, description }) => (
              <div key={key} className={cardSurface}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex min-h-[36px] cursor-pointer items-center gap-2.5 text-sm font-medium text-foreground">
                    <input
                      type="checkbox"
                      checked={form[key]}
                      disabled={!loaded || busy}
                      onChange={(e) => setForm({ ...form, [key]: e.target.checked })}
                      className="h-4 w-4 accent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                    />
                    {label}
                  </label>
                  <span className="text-xs text-muted">
                    Default: <span className="font-mono text-foreground">{formatBool(defaults[key])}</span> · Current:{" "}
                    <span className={`font-mono ${saved[key] ? "text-success-text" : "text-foreground"}`}>
                      {formatBool(saved[key])}
                    </span>
                  </span>
                </div>
                <p className="mt-1.5 pl-6 text-xs text-muted">{description}</p>
              </div>
            ))}
          </div>

          <fieldset className={cardSurface}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <legend className="px-1 text-sm font-medium text-foreground">Theme (theme)</legend>
              <span className="text-xs text-muted">
                Default: <span className="font-mono text-foreground">{defaults.theme}</span> · Current:{" "}
                <span className="font-mono text-accent-text">{saved.theme}</span>
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2.5">
              {THEMES.map((t) => {
                const active = form.theme === t.id;
                return (
                  <label
                    key={t.id}
                    className={`flex min-h-[38px] cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors ${
                      active
                        ? "border-accent bg-accent-soft text-foreground"
                        : "border-border-strong bg-background text-muted hover:border-accent/60 hover:text-foreground"
                    }`}
                  >
                    <input
                      type="radio"
                      name="theme"
                      value={t.id}
                      checked={active}
                      disabled={!loaded || busy}
                      onChange={() => setForm({ ...form, theme: t.id })}
                      className="accent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                    />
                    <span aria-hidden="true" className="flex overflow-hidden rounded border border-border-strong">
                      {t.swatch.map((c) => (
                        <span key={c} className="inline-block h-3.5 w-3.5" style={{ background: c }} />
                      ))}
                    </span>
                    {t.label}
                  </label>
                );
              })}
            </div>
          </fieldset>

          <fieldset className={cardSurface}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <legend className="px-1 text-sm font-medium text-foreground">Carousel styling (styling)</legend>
              <span className="text-xs text-muted">
                Default:{" "}
                <span className="font-mono text-foreground">
                  {defaults.styling.corner}/{defaults.styling.card}/{defaults.styling.padding}
                </span>{" "}
                · Current:{" "}
                <span className="font-mono text-accent-text">
                  {saved.styling.corner}/{saved.styling.card}/{saved.styling.padding}
                </span>
              </span>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-lg border border-border bg-background p-3">
                <p className="text-xs font-medium uppercase tracking-wider text-muted">Corner</p>
                <div className="mt-2 flex flex-col gap-1.5">
                  {CORNERS.map((opt) => (
                    <label key={opt.id} className="flex min-h-[32px] cursor-pointer items-center gap-2 text-sm text-foreground">
                      <input
                        type="radio"
                        name="styling-corner"
                        value={opt.id}
                        checked={form.styling.corner === opt.id}
                        disabled={!loaded || busy}
                        onChange={() => setForm({ ...form, styling: { ...form.styling, corner: opt.id } })}
                        className="accent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                      />
                      {opt.label}
                    </label>
                  ))}
                </div>
              </div>
              <div className="rounded-lg border border-border bg-background p-3">
                <p className="text-xs font-medium uppercase tracking-wider text-muted">Card</p>
                <div className="mt-2 flex flex-col gap-1.5">
                  {CARDS.map((opt) => (
                    <label key={opt.id} className="flex min-h-[32px] cursor-pointer items-center gap-2 text-sm text-foreground">
                      <input
                        type="radio"
                        name="styling-card"
                        value={opt.id}
                        checked={form.styling.card === opt.id}
                        disabled={!loaded || busy}
                        onChange={() => setForm({ ...form, styling: { ...form.styling, card: opt.id } })}
                        className="accent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                      />
                      {opt.label}
                    </label>
                  ))}
                </div>
              </div>
              <div className="rounded-lg border border-border bg-background p-3">
                <p className="text-xs font-medium uppercase tracking-wider text-muted">Padding</p>
                <div className="mt-2 flex flex-col gap-1.5">
                  {PADDINGS.map((opt) => (
                    <label key={opt.id} className="flex min-h-[32px] cursor-pointer items-center gap-2 text-sm text-foreground">
                      <input
                        type="radio"
                        name="styling-padding"
                        value={opt.id}
                        checked={form.styling.padding === opt.id}
                        disabled={!loaded || busy}
                        onChange={() => setForm({ ...form, styling: { ...form.styling, padding: opt.id } })}
                        className="accent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                      />
                      {opt.label}
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </fieldset>

          <fieldset className={cardSurface}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <legend className="px-1 text-sm font-medium text-foreground">Logo overlay (logo)</legend>
              <span className="text-xs text-muted">
                Default:{" "}
                <span className="font-mono text-foreground">
                  {formatBool(defaults.logo.enabled)}, {defaults.logo.corner}, {defaults.logo.size}, opacity{" "}
                  {defaults.logo.opacity}, all_slides {formatBool(defaults.logo.all_slides)}
                </span>{" "}
                · Current:{" "}
                <span className="font-mono text-accent-text">
                  {formatBool(saved.logo.enabled)}, {saved.logo.corner}, {saved.logo.size}, opacity {saved.logo.opacity}
                  , all_slides {formatBool(saved.logo.all_slides)}
                </span>
              </span>
            </div>
            <div className="mt-3 flex flex-col gap-4">
              <div className="flex flex-wrap gap-6">
                <label className="flex min-h-[36px] cursor-pointer items-center gap-2 text-sm text-foreground">
                  <input
                    type="checkbox"
                    checked={form.logo.enabled}
                    disabled={!loaded || busy}
                    onChange={(e) => setForm({ ...form, logo: { ...form.logo, enabled: e.target.checked } })}
                    className="h-4 w-4 accent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                  />
                  Logo enabled
                </label>
                <label className="flex min-h-[36px] cursor-pointer items-center gap-2 text-sm text-foreground">
                  <input
                    type="checkbox"
                    checked={form.logo.all_slides}
                    disabled={!loaded || busy}
                    onChange={(e) => setForm({ ...form, logo: { ...form.logo, all_slides: e.target.checked } })}
                    className="h-4 w-4 accent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                  />
                  Show on all slides
                </label>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="logo-corner" className="block text-xs font-medium text-muted">
                    Corner
                  </label>
                  <select
                    id="logo-corner"
                    value={form.logo.corner}
                    disabled={!loaded || busy}
                    onChange={(e) => setForm({ ...form, logo: { ...form.logo, corner: e.target.value as LogoCorner } })}
                    className={inputSurface}
                  >
                    {LOGO_CORNERS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="logo-size" className="block text-xs font-medium text-muted">
                    Size
                  </label>
                  <select
                    id="logo-size"
                    value={form.logo.size}
                    disabled={!loaded || busy}
                    onChange={(e) => setForm({ ...form, logo: { ...form.logo, size: e.target.value as LogoSize } })}
                    className={inputSurface}
                  >
                    {LOGO_SIZES.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="logo-opacity" className="block text-xs font-medium text-muted">
                    Opacity (<span className="font-mono text-foreground">{form.logo.opacity.toFixed(2)}</span>)
                  </label>
                  <input
                    id="logo-opacity"
                    type="range"
                    min={0.6}
                    max={1}
                    step={0.05}
                    value={form.logo.opacity}
                    disabled={!loaded || busy}
                    onChange={(e) => {
                      const nextOpacity = Math.round(Number.parseFloat(e.target.value) * 100) / 100;
                      setForm({ ...form, logo: { ...form.logo, opacity: nextOpacity } });
                    }}
                    className={`mt-2 min-h-[28px] w-full accent-accent ${focusRing}`}
                  />
                  <div className="flex justify-between font-mono text-xs text-muted">
                    <span>0.60</span>
                    <span>1.00</span>
                  </div>
                </div>
              </div>
            </div>
          </fieldset>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <fieldset className={cardSurface}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <legend className="px-1 text-sm font-medium text-foreground">Variants per post (variants)</legend>
                <span className="text-xs text-muted">
                  Default: <span className="font-mono text-foreground">{defaults.variants}</span> · Current:{" "}
                  <span className="font-mono text-accent-text">{saved.variants}</span>
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {VARIANTS_OPTIONS.map((opt) => {
                  const active = form.variants === opt.value;
                  return (
                    <label
                      key={opt.value}
                      className={`flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm transition-colors ${
                        active
                          ? "border-accent bg-accent-soft text-foreground"
                          : "border-border-strong bg-background text-muted hover:border-accent/60 hover:text-foreground"
                      }`}
                    >
                      <input
                        type="radio"
                        name="variants"
                        value={opt.value}
                        checked={active}
                        disabled={!loaded || busy}
                        onChange={() => setForm({ ...form, variants: opt.value })}
                        className="accent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                      />
                      {opt.label}
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <fieldset className={cardSurface}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <legend className="px-1 text-sm font-medium text-foreground">Default length tier (length)</legend>
                <span className="text-xs text-muted">
                  Default: <span className="font-mono text-foreground">{defaults.length}</span> · Current:{" "}
                  <span className="font-mono text-accent-text">{saved.length}</span>
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {LENGTH_OPTIONS.map((opt) => {
                  const active = form.length === opt.value;
                  return (
                    <label
                      key={opt.value}
                      className={`flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm transition-colors ${
                        active
                          ? "border-accent bg-accent-soft text-foreground"
                          : "border-border-strong bg-background text-muted hover:border-accent/60 hover:text-foreground"
                      }`}
                    >
                      <input
                        type="radio"
                        name="length"
                        value={opt.value}
                        checked={active}
                        disabled={!loaded || busy}
                        onChange={() => setForm({ ...form, length: opt.value })}
                        className="accent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                      />
                      {opt.label}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </div>

          <fieldset className={cardSurface}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <legend className="px-1 text-sm font-medium text-foreground">Performance loop (performance_loop)</legend>
              <span className="text-xs text-muted">
                Default:{" "}
                <span className="font-mono text-foreground">
                  {formatBool(defaults.performance_loop.enabled)}, min_posts {defaults.performance_loop.min_posts},
                  min_group {defaults.performance_loop.min_group}
                </span>{" "}
                · Current:{" "}
                <span className="font-mono text-accent-text">
                  {formatBool(saved.performance_loop.enabled)}, min_posts {saved.performance_loop.min_posts}, min_group{" "}
                  {saved.performance_loop.min_group}
                </span>
              </span>
            </div>
            <div className="mt-3 flex flex-col gap-3">
              <label className="flex min-h-[36px] cursor-pointer items-center gap-2 text-sm text-foreground">
                <input
                  type="checkbox"
                  checked={form.performance_loop.enabled}
                  disabled={!loaded || busy}
                  onChange={(e) =>
                    setForm({ ...form, performance_loop: { ...form.performance_loop, enabled: e.target.checked } })
                  }
                  className="h-4 w-4 accent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                />
                Performance ranking enabled
              </label>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="perf-min-posts" className="block text-xs font-medium text-muted">
                    Minimum logged posts (min_posts)
                  </label>
                  <input
                    id="perf-min-posts"
                    type="number"
                    min={1}
                    step={1}
                    value={minPostsInput}
                    disabled={!loaded || busy}
                    onChange={(e) => setMinPostsInput(e.target.value)}
                    className={inputSurface}
                  />
                </div>
                <div>
                  <label htmlFor="perf-min-group" className="block text-xs font-medium text-muted">
                    Minimum posts per topic/format group (min_group)
                  </label>
                  <input
                    id="perf-min-group"
                    type="number"
                    min={1}
                    step={1}
                    value={minGroupInput}
                    disabled={!loaded || busy}
                    onChange={(e) => setMinGroupInput(e.target.value)}
                    className={inputSurface}
                  />
                </div>
              </div>
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button type="submit" disabled={!loaded || busy} className={btnPrimary}>
              {busy ? "Saving..." : "Save settings"}
            </button>
            <button type="button" onClick={handleResetDefaults} disabled={!loaded || busy} className={btnSecondary}>
              Reset to defaults
            </button>
            <p role="status" className="text-sm text-success-text">
              {status}
            </p>
          </div>
        </section>
      </form>

      <section aria-labelledby="keys-heading" className="flex flex-col gap-3">
        <div>
          <h2 id="keys-heading" className="text-lg font-semibold text-foreground">
            2. API keys status
          </h2>
          <p className="mt-1 text-xs text-muted">
            Read from <span className="font-mono text-foreground">.env.local</span> on this computer. Only presence
            (Configured or Not set) is exposed.
          </p>
        </div>
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-border bg-background/70 text-left text-xs uppercase tracking-wider text-muted">
                <th className="px-4 py-2.5 font-medium">Environment variable</th>
                <th className="px-4 py-2.5 font-medium">Purpose</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {KEY_LABELS.map(({ field, envName, purpose }) => {
                const configured = settings.keys[field];
                return (
                  <tr key={field} className="border-b border-border last:border-b-0">
                    <td className="px-4 py-3 font-mono text-xs text-foreground">{envName}</td>
                    <td className="px-4 py-3 text-muted">{purpose}</td>
                    <td className="px-4 py-3">
                      <span
                        className={
                          configured
                            ? "inline-flex items-center rounded-full border border-success-border bg-success-bg px-2.5 py-0.5 text-xs font-medium text-success-text"
                            : "inline-flex items-center rounded-full border border-border bg-background px-2.5 py-0.5 text-xs font-medium text-muted"
                        }
                      >
                        {configured ? "Configured" : "Not set"}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="models-heading" className="flex flex-col gap-3">
        <div>
          <h2 id="models-heading" className="text-lg font-semibold text-foreground">
            3. Task-to-model routing
          </h2>
          <p className="mt-1 text-xs text-muted">
            Loaded dynamically from <span className="font-mono text-foreground">config/models.json</span>.
          </p>
        </div>
        {orderedModelTasks.length === 0 ? (
          <p className="rounded-xl border border-border bg-surface p-4 text-sm text-muted">
            No model routes found in config/models.json.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border bg-surface">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-border bg-background/70 text-left text-xs uppercase tracking-wider text-muted">
                  <th className="px-4 py-2.5 font-medium">Task</th>
                  <th className="px-4 py-2.5 font-medium">Primary model</th>
                  <th className="px-4 py-2.5 font-medium">Fallbacks</th>
                </tr>
              </thead>
              <tbody>
                {orderedModelTasks.map((task) => {
                  const route = settings.models[task];
                  return (
                    <tr key={task} className="border-b border-border align-top last:border-b-0">
                      <td className="px-4 py-3 font-mono text-xs font-medium text-accent-text">{task}</td>
                      <td className="px-4 py-3 font-mono text-xs break-all text-foreground">{route.primary}</td>
                      <td className="px-4 py-3 font-mono text-xs break-all text-muted">
                        {route.fallback.length > 0 ? route.fallback.join(", ") : "None"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="search-calls-heading" className="flex flex-col gap-3">
        <div>
          <h2 id="search-calls-heading" className="text-lg font-semibold text-foreground">
            4. Session search &amp; scrape calls
          </h2>
          <p className="mt-1 text-xs text-muted">
            Counts external Trend Mode lookups made during this server session. Stays at 0 when Trend Mode is off.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className={cardSurface}>
            <p className="text-xs uppercase tracking-wider text-muted">Tavily</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-foreground">{settings.searchCalls.tavily}</p>
          </div>
          <div className={cardSurface}>
            <p className="text-xs uppercase tracking-wider text-muted">Firecrawl</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-foreground">{settings.searchCalls.firecrawl}</p>
          </div>
          <div className={cardSurface}>
            <p className="text-xs uppercase tracking-wider text-muted">Total</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-success-text">{settings.searchCalls.total}</p>
          </div>
        </div>
      </section>
    </div>
  );
}
