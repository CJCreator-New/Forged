"use client";

import { useId, useState, type ReactNode } from "react";
import { Alert, Button, Card, Checkbox, DefaultCurrent, Field, focusRingOffset, RadioCards, Select, StatusText, TextInput } from "@/components/ui";
import type { FeaturesConfig } from "@/lib/config/schemas";
import { apiJson, errorText, NETWORK_ERROR } from "@/lib/client/api";
import { useAction, useMountLoad } from "@/lib/client/use-action";
import { CARDS, CORNERS, PADDINGS } from "@/lib/deck/styling";
import { THEME_NAMES, THEMES } from "@/lib/deck/themes";
import { FEATURE_DEFAULTS } from "@/lib/features/defaults";

type FeatureState = FeaturesConfig;
type Rec = Record<string, unknown>;
type SwitchRow = { key: string; defaultValue: unknown; currentValue: unknown };
type ModelRoute = { primary: string; fallback: string[] };
type BoolKey = "trend_mode" | "humanise" | "carousel_render" | "icons" | "linter_soft_warnings";

const D: FeatureState = FEATURE_DEFAULTS;
const KEY_FIELDS = ["openrouter", "anthropic", "openai", "tavily", "firecrawl"] as const;
const LOGO_CORNERS = ["top-left", "top-right", "bottom-left", "bottom-right"] as const;
const SIZES = PADDINGS; // small / medium / large
const LENGTHS = ["short", "medium", "long"] as const;
const TASK_ORDER = ["ideas", "pillar", "adapt", "slides", "humanise", "variants"];

const BOOLEAN_SWITCHES: { key: BoolKey; label: string; description: string }[] = [
  { key: "trend_mode", label: "Trend mode", description: "Search live web sources via Tavily/Firecrawl before generating daily ideas." },
  { key: "humanise", label: "Humanise", description: "Run the rewrite pass to strip stiff phrasing while preserving numbers." },
  { key: "carousel_render", label: "Carousel rendering", description: "Allow generating slide decks and rendering PNG/PDF assets in Chromium." },
  { key: "icons", label: "Icons", description: "Include Lucide icons inside rendered carousel slides." },
  { key: "linter_soft_warnings", label: "Linter soft warnings", description: "Show non-blocking style warnings (AI tells, hook length, hashtags, unsourced numbers)." },
];

const KEY_LABELS: { field: (typeof KEY_FIELDS)[number]; envName: string; purpose: string }[] = [
  { field: "openrouter", envName: "OPENROUTER_API_KEY", purpose: "Primary & fallback LLM gateway" },
  { field: "anthropic", envName: "ANTHROPIC_API_KEY", purpose: "Optional Anthropic adapter" },
  { field: "openai", envName: "OPENAI_API_KEY", purpose: "Optional OpenAI adapter" },
  { field: "tavily", envName: "TAVILY_API_KEY", purpose: "Trend Mode web search" },
  { field: "firecrawl", envName: "FIRECRAWL_API_KEY", purpose: "Optional Trend Mode page scraping" },
];

/** "very-rounded" -> "Very rounded", "top-left" -> "Top left". */
const label = (id: string) => id[0].toUpperCase() + id.slice(1).replace("-", " ");
const opts = <V extends string>(ids: readonly V[]) => ids.map((value) => ({ value, label: label(value) }));
const isRecord = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
const rec = (v: unknown): Rec => (isRecord(v) ? v : {});
const oneOf = <T,>(list: readonly T[], v: unknown, fb: T): T => (list.includes(v as T) ? (v as T) : fb);
const bool = (v: unknown, fb: boolean) => (typeof v === "boolean" ? v : fb);
const posInt = (v: unknown, fb: number) => (typeof v === "number" && Number.isInteger(v) && v >= 1 ? v : fb);
const opacityOf = (v: unknown, fb: number) =>
  typeof v === "number" && Number.isFinite(v) && v >= 0.6 && v <= 1 ? Math.round(v * 100) / 100 : fb;
const onOff = (v: boolean) => (v ? "On" : "Off");
const errMessage = (data: unknown, fallback: string) => errorText(data, fallback, { useMessage: true });

function extractFeatureState(rows: SwitchRow[], which: "currentValue" | "defaultValue"): FeatureState {
  const by = new Map<string, unknown>(rows.map((row) => [row.key, row[which]]));
  const s = rec(by.get("styling"));
  const l = rec(by.get("logo"));
  const p = rec(by.get("performance_loop"));
  return {
    trend_mode: bool(by.get("trend_mode"), D.trend_mode),
    humanise: bool(by.get("humanise"), D.humanise),
    carousel_render: bool(by.get("carousel_render"), D.carousel_render),
    icons: bool(by.get("icons"), D.icons),
    linter_soft_warnings: bool(by.get("linter_soft_warnings"), D.linter_soft_warnings),
    theme: oneOf(THEME_NAMES, by.get("theme"), D.theme),
    styling: {
      corner: oneOf(CORNERS, s.corner, D.styling.corner),
      card: oneOf(CARDS, s.card, D.styling.card),
      padding: oneOf(PADDINGS, s.padding, D.styling.padding),
    },
    logo: {
      enabled: bool(l.enabled, D.logo.enabled),
      corner: oneOf(LOGO_CORNERS, l.corner, D.logo.corner),
      size: oneOf(SIZES, l.size, D.logo.size),
      opacity: opacityOf(l.opacity, D.logo.opacity),
      all_slides: bool(l.all_slides, D.logo.all_slides),
    },
    variants: oneOf([1, 2, 3] as const, by.get("variants"), D.variants),
    length: oneOf(LENGTHS, by.get("length"), D.length),
    performance_loop: {
      enabled: bool(p.enabled, D.performance_loop.enabled),
      min_posts: posInt(p.min_posts, D.performance_loop.min_posts),
      min_group: posInt(p.min_group, D.performance_loop.min_group),
    },
  };
}

function parseSettings(json: Rec) {
  const keys = rec(json.keys);
  const calls = rec(json.searchCalls);
  const models: Record<string, ModelRoute> = {};
  for (const [task, route] of Object.entries(rec(json.models))) {
    if (!isRecord(route)) continue;
    models[task] = {
      primary: typeof route.primary === "string" ? route.primary : "",
      fallback: Array.isArray(route.fallback) ? route.fallback.filter((item): item is string => typeof item === "string") : [],
    };
  }
  const count = (v: unknown) => (typeof v === "number" ? v : 0);
  return {
    keys: Object.fromEntries(KEY_FIELDS.map((k) => [k, keys[k] === true])) as Record<(typeof KEY_FIELDS)[number], boolean>,
    models,
    searchCalls: { tavily: count(calls.tavily), firecrawl: count(calls.firecrawl), total: count(calls.total) },
  };
}

const logoText = (l: FeatureState["logo"]) =>
  `${onOff(l.enabled)}, ${l.corner}, ${l.size}, opacity ${l.opacity}, all_slides ${onOff(l.all_slides)}`;
const perfText = (p: FeatureState["performance_loop"]) => `${onOff(p.enabled)}, min_posts ${p.min_posts}, min_group ${p.min_group}`;

/**
 * Fieldset card with the title and the "Default · Current" note on one row.
 * A <legend> only names its fieldset as the first child, and wrapping it for the flex row breaks that,
 * so the title is a plain span and the fieldset (role group) is named with aria-labelledby.
 */
function FeatureCard({ legend, def, current, children }: { legend: string; def: ReactNode; current: ReactNode; children: ReactNode }) {
  const titleId = useId();
  return (
    <Card as="fieldset" pad="p-4" aria-labelledby={titleId}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span id={titleId} className="px-1 text-sm font-medium text-foreground">
          {legend}
        </span>
        <DefaultCurrent def={def} current={current} />
      </div>
      {children}
    </Card>
  );
}

function SectionHead({ id, title, children }: { id: string; title: ReactNode; children: ReactNode }) {
  return (
    <div>
      <h2 id={id} className="text-lg font-semibold text-foreground">
        {title}
      </h2>
      <p className="mt-1 text-xs text-muted">{children}</p>
    </div>
  );
}

function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <Card className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-border bg-background/70 text-left text-xs uppercase tracking-wider text-muted">
            {head.map((h) => (
              <th key={h} className="px-4 py-2.5 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </Card>
  );
}

export default function SettingsFlow() {
  const [loaded, setLoaded] = useState(false);
  const { busy, error, status, setError, setStatus, run } = useAction<"save">();
  const off = !loaded || busy !== "";

  const [defaults, setDefaults] = useState<FeatureState>(D);
  const [saved, setSaved] = useState<FeatureState>(D);
  const [form, setForm] = useState<FeatureState>(D);
  // Keep numeric inputs editable as strings while typing, validated cleanly on submit
  const [minPostsInput, setMinPostsInput] = useState(String(D.performance_loop.min_posts));
  const [minGroupInput, setMinGroupInput] = useState(String(D.performance_loop.min_group));
  const [settings, setSettings] = useState(() => parseSettings({}));

  const set = (patch: Partial<FeatureState>) => setForm({ ...form, ...patch });
  const setLogo = (patch: Partial<FeatureState["logo"]>) => set({ logo: { ...form.logo, ...patch } });

  function applySaved(cur: FeatureState) {
    setSaved(cur);
    setForm(cur);
    setMinPostsInput(String(cur.performance_loop.min_posts));
    setMinGroupInput(String(cur.performance_loop.min_group));
  }

  function applyLoadedFeatures(rows: SwitchRow[]) {
    setDefaults(extractFeatureState(rows, "defaultValue"));
    applySaved(extractFeatureState(rows, "currentValue"));
  }

  useMountLoad(async (isCancelled) => {
    const [feat, sets] = await Promise.all([apiJson<unknown>("/api/features"), apiJson<unknown>("/api/settings")]);
    if (isCancelled()) return;
    setLoaded(true);
    if (!feat.status || !sets.status) return setError(NETWORK_ERROR);
    let msg = "";
    if (!feat.ok || !Array.isArray(feat.data)) msg = errMessage(feat.data, "Could not load feature switches.");
    else applyLoadedFeatures(feat.data as SwitchRow[]);
    if (!sets.ok || !isRecord(sets.data)) msg = msg || errMessage(sets.data, "Could not load settings details.");
    else setSettings(parseSettings(sets.data));
    if (msg) setError(msg);
  }, []);

  const persistFeatures = (payload: FeatureState, successMessage: string) =>
    run("save", async () => {
      const res = await apiJson("/api/features", { method: "PATCH", body: payload });
      if (!res.ok) return setError(errMessage(res.data, "Could not save settings."));
      const refresh = await apiJson<unknown>("/api/features");
      if (!refresh.status) return setError(NETWORK_ERROR);
      if (refresh.ok && Array.isArray(refresh.data)) applyLoadedFeatures(refresh.data as SwitchRow[]);
      else applySaved(payload);
      setStatus(successMessage);
    });

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const minPosts = Number(minPostsInput);
    const minGroup = Number(minGroupInput);
    if (!Number.isInteger(minPosts) || minPosts < 1) return setError("Performance loop min_posts must be an integer of at least 1.");
    if (!Number.isInteger(minGroup) || minGroup < 1) return setError("Performance loop min_group must be an integer of at least 1.");
    const opacity = Math.round(form.logo.opacity * 100) / 100;
    if (!Number.isFinite(opacity) || opacity < 0.6 || opacity > 1) return setError("Logo opacity must be a number between 0.6 and 1.0.");
    const payload: FeatureState = {
      ...form,
      logo: { ...form.logo, opacity },
      performance_loop: { enabled: form.performance_loop.enabled, min_posts: minPosts, min_group: minGroup },
    };
    await persistFeatures(payload, "Saved settings to config/features.json.");
  }

  const orderedModelTasks = [
    ...TASK_ORDER.filter((t) => t in settings.models),
    ...Object.keys(settings.models).filter((t) => !TASK_ORDER.includes(t)),
  ];

  const selectField = (id: string, text: string, value: string, ids: readonly string[], onPick: (v: string) => void) => (
    <div>
      <Field id={id} label={text} look="block">
        <Select id={id} value={value} disabled={off} onChange={(e) => onPick(e.target.value)} look="surface">
          {opts(ids).map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </Field>
    </div>
  );

  const numberField = (id: string, text: string, value: string, onType: (v: string) => void) => (
    <div>
      <Field id={id} label={text} look="block">
        <TextInput id={id} type="number" min={1} step={1} value={value} disabled={off} onChange={(e) => onType(e.target.value)} look="surface" />
      </Field>
    </div>
  );

  return (
    <div className="mt-6 flex flex-col gap-8">
      <Alert mode="live" pad="px-4 py-3">
        {error}
      </Alert>

      {!loaded && <StatusText>Loading settings...</StatusText>}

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
              <Card key={key} pad="p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Checkbox look="row-strong" box="plain" checked={form[key]} disabled={off} onChange={(e) => set({ [key]: e.target.checked })}>
                    {label}
                  </Checkbox>
                  <DefaultCurrent def={onOff(defaults[key])} current={onOff(saved[key])} tone={saved[key] ? "success" : "foreground"} />
                </div>
                <p className="mt-1.5 pl-6 text-xs text-muted">{description}</p>
              </Card>
            ))}
          </div>

          <FeatureCard legend="Theme (theme)" def={defaults.theme} current={saved.theme}>
            <RadioCards
              name="theme"
              value={form.theme}
              options={THEME_NAMES.map((t) => ({ value: t, label: label(t), swatch: [THEMES[t].bg, THEMES[t].text, THEMES[t].accent] }))}
              onChange={(theme) => set({ theme })}
              look="card-tall"
              className="mt-3 flex flex-wrap gap-2.5"
              disabled={off}
            />
          </FeatureCard>

          <FeatureCard
            legend="Carousel styling (styling)"
            def={`${defaults.styling.corner}/${defaults.styling.card}/${defaults.styling.padding}`}
            current={`${saved.styling.corner}/${saved.styling.card}/${saved.styling.padding}`}
          >
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
              {([
                ["Corner", "corner", CORNERS],
                ["Card", "card", CARDS],
                ["Padding", "padding", PADDINGS],
              ] as const).map(([title, key, ids]) => (
                <div key={key} role="radiogroup" aria-labelledby={`styling-${key}-title`} className="rounded-lg border border-border bg-background p-3">
                  <p id={`styling-${key}-title`} className="text-xs font-medium uppercase tracking-wider text-muted">
                    {title}
                  </p>
                  <RadioCards<string>
                    name={`styling-${key}`}
                    value={form.styling[key]}
                    options={opts(ids)}
                    onChange={(v) => set({ styling: { ...form.styling, [key]: v } })}
                    look="plain"
                    className="mt-2 flex flex-col gap-1.5"
                    disabled={off}
                  />
                </div>
              ))}
            </div>
          </FeatureCard>

          <FeatureCard legend="Logo overlay (logo)" def={logoText(defaults.logo)} current={logoText(saved.logo)}>
            <div className="mt-3 flex flex-col gap-4">
              <div className="flex flex-wrap gap-6">
                <Checkbox look="row" box="plain" checked={form.logo.enabled} disabled={off} onChange={(e) => setLogo({ enabled: e.target.checked })}>
                  Logo enabled
                </Checkbox>
                <Checkbox look="row" box="plain" checked={form.logo.all_slides} disabled={off} onChange={(e) => setLogo({ all_slides: e.target.checked })}>
                  Show on all slides
                </Checkbox>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                {selectField("logo-corner", "Corner", form.logo.corner, LOGO_CORNERS, (v) => setLogo({ corner: v as FeatureState["logo"]["corner"] }))}
                {selectField("logo-size", "Size", form.logo.size, SIZES, (v) => setLogo({ size: v as FeatureState["logo"]["size"] }))}
                <div>
                  <Field
                    id="logo-opacity"
                    look="block"
                    label={
                      <>
                        Opacity (<span className="font-mono text-foreground">{form.logo.opacity.toFixed(2)}</span>)
                      </>
                    }
                  >
                    <input
                      id="logo-opacity"
                      type="range"
                      min={0.6}
                      max={1}
                      step={0.05}
                      value={form.logo.opacity}
                      disabled={off}
                      onChange={(e) => setLogo({ opacity: Math.round(Number.parseFloat(e.target.value) * 100) / 100 })}
                      className={`mt-2 min-h-[28px] w-full accent-accent ${focusRingOffset}`}
                    />
                  </Field>
                  <div className="flex justify-between font-mono text-xs text-muted">
                    <span>0.60</span>
                    <span>1.00</span>
                  </div>
                </div>
              </div>
            </div>
          </FeatureCard>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FeatureCard legend="Variants per post (variants)" def={defaults.variants} current={saved.variants}>
              <RadioCards
                name="variants"
                value={form.variants}
                options={[
                  { value: 1, label: "1 (Off)" },
                  { value: 2, label: "2" },
                  { value: 3, label: "3" },
                ]}
                onChange={(variants) => set({ variants })}
                look="card-sm"
                className="mt-3 flex flex-wrap gap-2"
                disabled={off}
              />
            </FeatureCard>
            <FeatureCard legend="Default length tier (length)" def={defaults.length} current={saved.length}>
              <RadioCards
                name="length"
                value={form.length}
                options={opts(LENGTHS)}
                onChange={(length) => set({ length })}
                look="card-sm"
                className="mt-3 flex flex-wrap gap-2"
                disabled={off}
              />
            </FeatureCard>
          </div>

          <FeatureCard legend="Performance loop (performance_loop)" def={perfText(defaults.performance_loop)} current={perfText(saved.performance_loop)}>
            <div className="mt-3 flex flex-col gap-3">
              <Checkbox
                look="row"
                box="plain"
                checked={form.performance_loop.enabled}
                disabled={off}
                onChange={(e) => set({ performance_loop: { ...form.performance_loop, enabled: e.target.checked } })}
              >
                Performance ranking enabled
              </Checkbox>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {numberField("perf-min-posts", "Minimum logged posts (min_posts)", minPostsInput, setMinPostsInput)}
                {numberField("perf-min-group", "Minimum posts per topic/format group (min_group)", minGroupInput, setMinGroupInput)}
              </div>
            </div>
          </FeatureCard>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button type="submit" variant="primary-offset" disabled={off}>
              {busy ? "Saving..." : "Save settings"}
            </Button>
            <Button type="button" variant="secondary-offset" onClick={() => persistFeatures(defaults, "Reset all switches to default values.")} disabled={off}>
              Reset to defaults
            </Button>
            <StatusText ink="success">{status}</StatusText>
          </div>
        </section>
      </form>

      <section aria-labelledby="keys-heading" className="flex flex-col gap-3">
        <SectionHead id="keys-heading" title="2. API keys status">
          Read from <span className="font-mono text-foreground">.env.local</span> on this computer. Only presence (Configured or Not set) is
          exposed.
        </SectionHead>
        <Table head={["Environment variable", "Purpose", "Status"]}>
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
        </Table>
      </section>

      <section aria-labelledby="models-heading" className="flex flex-col gap-3">
        <SectionHead id="models-heading" title="3. Task-to-model routing">
          Loaded dynamically from <span className="font-mono text-foreground">config/models.json</span>.
        </SectionHead>
        {orderedModelTasks.length === 0 ? (
          <p className="rounded-xl border border-border bg-surface p-4 text-sm text-muted">No model routes found in config/models.json.</p>
        ) : (
          <Table head={["Task", "Primary model", "Fallbacks"]}>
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
          </Table>
        )}
      </section>

      <section aria-labelledby="search-calls-heading" className="flex flex-col gap-3">
        <SectionHead id="search-calls-heading" title="4. Session search & scrape calls">
          Counts external Trend Mode lookups made during this server session. Stays at 0 when Trend Mode is off.
        </SectionHead>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {(
            [
              ["Tavily", settings.searchCalls.tavily, "text-foreground"],
              ["Firecrawl", settings.searchCalls.firecrawl, "text-foreground"],
              ["Total", settings.searchCalls.total, "text-success-text"],
            ] as const
          ).map(([name, n, ink]) => (
            <Card key={name} pad="p-4">
              <p className="text-xs uppercase tracking-wider text-muted">{name}</p>
              <p className={`mt-1 font-mono text-2xl font-semibold ${ink}`}>{n}</p>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
