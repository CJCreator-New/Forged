"use client";

import { useRef, type FocusEvent } from "react";
import { Alert, Button, Field, Icon, RadioCards, SectionHeader, Segmented, Select, StatusText, Switch, TextInput, cls, cx } from "@/components/ui";
import { CARDS, CORNERS, PADDINGS } from "@/lib/deck/styling";
import { THEME_NAMES, THEMES } from "@/lib/deck/themes";
import { ChoiceRow, DisclosureRow, FeatureGroup, KeyName, StackRow, SwitchRow } from "./feature-rows";
import { FEATURE_LABELS, LENGTHS, LOGO_CORNERS, SIZES, label, logoText, opts, stylingText, unsavedSummary, type BoolKey, type FeatureState } from "./features";
import { FEATURES_FILE, type FeatureForm } from "./use-feature-form";

const DRAFTING_SWITCHES: { key: BoolKey; description: string }[] = [
  { key: "trend_mode", description: "Search the web with Tavily and Firecrawl before suggesting daily angles." },
  { key: "humanise", description: "Rewrite stiff phrasing after drafting. Numbers stay as written." },
  { key: "linter_soft_warnings", description: "Show style warnings that never block export: AI tells, hook length, hashtags and unsourced numbers." },
];

const CAROUSEL_SWITCHES: { key: BoolKey; description: string }[] = [
  { key: "carousel_render", description: "Generate slide decks and render PNG and PDF files in Chromium." },
  { key: "icons", description: "Add Lucide icons to rendered slides." },
];

const VARIANT_OPTIONS = [
  { value: 1, label: "1 (Off)" },
  { value: 2, label: "2" },
  { value: 3, label: "3" },
] as const;

const STYLING_ROWS = [
  ["Corner", "corner", CORNERS],
  ["Card", "card", CARDS],
  ["Padding", "padding", PADDINGS],
] as const;

const wrapping = (ids: readonly string[]) =>
  ids.map((value) => ({ value, label: <span className="py-1 text-center leading-tight whitespace-normal">{label(value)}</span> }));

const THEME_OPTIONS = THEME_NAMES.map((t) => ({ value: t, label: label(t), swatch: [THEMES[t].bg, THEMES[t].text, THEMES[t].accent] }));

const NUMBER_FIELD = "@2xl:row-span-4 @2xl:grid-rows-subgrid";

const STICKY = "sticky bottom-[calc(var(--tabbar)+env(safe-area-inset-bottom)+0.5rem)] border-border-strong bg-raised shadow-2 lg:bottom-4 short:static";

function SaveBar({ f, barRef }: { f: FeatureForm; barRef: React.Ref<HTMLDivElement> }) {
  const dirty = f.changed.length > 0;
  const saving = f.busy === "save";
  return (
    <div ref={barRef} className={cx("z-(--z-sticky) rounded-xl border px-4 py-3", dirty ? STICKY : "border-border bg-surface shadow-1")}>
      <Alert mode="live" className="not-empty:mb-3">
        {f.error}
      </Alert>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="flex min-w-0 flex-1 basis-40 items-start gap-2">
          {dirty ? (
            <Icon name="circle-dot" size={16} className="mt-0.5 text-warning-text" />
          ) : (
            <Icon name="circle-check" size={16} className={cx("mt-0.5", f.status ? "text-success-text" : "text-subtle")} />
          )}
          <div className="min-w-0">
            <StatusText ink={dirty ? "foreground" : f.status ? "success" : "muted"} className={dirty ? "font-medium" : undefined}>
              {dirty ? unsavedSummary(f.changed) : f.status || unsavedSummary(f.changed)}
            </StatusText>
            <p className="text-meta text-subtle @max-md:hidden">{dirty ? f.changed.map((key) => FEATURE_LABELS[key]).join(", ") : "Changes take effect after you save."}</p>
          </div>
        </div>
        <Button type="submit" variant="primary" icon="save" loading={saving} disabled={f.off}>
          {saving ? "Saving…" : "Save settings"}
        </Button>
      </div>
    </div>
  );
}

export function FeaturesSection({ f }: { f: FeatureForm }) {
  const { form, defaults, saved, set, setLogo, off } = f;
  const barRef = useRef<HTMLDivElement>(null);
  const dirty = (key: keyof FeatureState) => f.changed.includes(key);

  function keepClearOfBar(e: FocusEvent<HTMLFormElement>) {
    const el = e.target;
    requestAnimationFrame(() => {
      const bar = barRef.current;
      if (!bar || bar.contains(el) || !el.matches(":focus-visible") || getComputedStyle(bar).position !== "sticky") return;
      const overlap = el.getBoundingClientRect().bottom + 12 - bar.getBoundingClientRect().top;
      if (overlap > 0) window.scrollBy({ top: overlap });
    });
  }

  const switchRow = ({ key, description }: { key: BoolKey; description: string }) => (
    <SwitchRow
      key={key}
      id={`feature-${key}`}
      label={FEATURE_LABELS[key]}
      description={description}
      def={defaults[key]}
      on={form[key]}
      dirty={dirty(key)}
      disabled={off}
      onToggle={() => set({ [key]: !form[key] })}
    />
  );

  return (
    <section id="features" aria-labelledby="features-title" className="grid scroll-mt-4 gap-6">
      <SectionHeader
        id="features-title"
        title="Features"
        description={
          <>
            Saved in <code className={cls.path}>{FEATURES_FILE}</code> when you save.
          </>
        }
      />
      {f.loadError && (
        <Alert mode="bare">
          <span className="block">{f.loadError} The defaults are shown below, so saving now replaces your saved values.</span>
          <Button type="button" variant="secondary" size="sm" icon="refresh-cw" className="mt-3" loading={f.busy === "reload"} disabled={off} onClick={f.reload}>
            Try again
          </Button>
        </Alert>
      )}

      <form onSubmit={f.save} onFocusCapture={keepClearOfBar} className="grid gap-8">
        <FeatureGroup id="drafting" title="Drafting" description="How daily and weekly posts are written.">
          {DRAFTING_SWITCHES.map(switchRow)}
          <ChoiceRow
            titleId="variants-title"
            title={FEATURE_LABELS.variants}
            keyName="variants"
            dirty={dirty("variants")}
            description={`Versions drafted for each post. Default: ${defaults.variants}.`}
          >
            <Segmented name="variants" labelledBy="variants-title" size="md" fill className="@2xl:w-auto" value={form.variants} options={VARIANT_OPTIONS} onChange={(variants) => set({ variants })} disabled={off} />
          </ChoiceRow>
          <ChoiceRow
            titleId="length-title"
            title={FEATURE_LABELS.length}
            keyName="length"
            dirty={dirty("length")}
            description={`Length new drafts start at. Default: ${label(defaults.length)}.`}
          >
            <Segmented name="length" labelledBy="length-title" size="md" fill className="@2xl:w-auto" value={form.length} options={opts(LENGTHS)} onChange={(length) => set({ length })} disabled={off} />
          </ChoiceRow>
        </FeatureGroup>

        <FeatureGroup id="carousel" title="Carousel" description="Defaults for slide decks. The Carousel screen can change them too.">
          {CAROUSEL_SWITCHES.map(switchRow)}
          <StackRow
            titleId="theme-title"
            title={FEATURE_LABELS.theme}
            keyName="theme"
            dirty={dirty("theme")}
            description={`Colours for new decks. Default: ${label(defaults.theme)}.`}
          >
            <div role="radiogroup" aria-labelledby="theme-title">
              <RadioCards name="theme" className="grid gap-2 @md:flex @md:flex-wrap" value={form.theme} options={THEME_OPTIONS} onChange={(theme) => set({ theme })} disabled={off} />
            </div>
          </StackRow>
          <DisclosureRow titleId="styling-title" title={FEATURE_LABELS.styling} keyName="styling" dirty={dirty("styling")} summary={stylingText(form.styling)}>
            {STYLING_ROWS.map(([title, key, ids]) => (
              <div key={key} className="grid gap-1.5 @2xl:grid-cols-[6rem_auto] @2xl:items-center @2xl:justify-start @2xl:gap-4">
                <span id={`styling-${key}-title`} className="text-sm text-muted">
                  {title}
                </span>
                <Segmented<string>
                  name={`styling-${key}`}
                  labelledBy={`styling-${key}-title`}
                  size="md"
                  fill
                  className="@2xl:w-96"
                  value={form.styling[key]}
                  options={wrapping(ids)}
                  onChange={(v) => set({ styling: { ...form.styling, [key]: v } })}
                  disabled={off}
                />
              </div>
            ))}
            <p className="text-meta text-subtle">Default: {stylingText(defaults.styling)}.</p>
          </DisclosureRow>
          <DisclosureRow titleId="logo-title" title={FEATURE_LABELS.logo} keyName="logo" dirty={dirty("logo")} summary={logoText(form.logo)}>
            <div className="grid gap-2">
              <Switch
                id="logo-enabled"
                on={form.logo.enabled}
                disabled={off}
                onToggle={() => setLogo({ enabled: !form.logo.enabled })}
                label="Logo enabled"
                help="Put your logo on rendered slides. Add the logo file on the Carousel screen."
              />
              <Switch
                id="logo-all-slides"
                on={form.logo.all_slides}
                disabled={off}
                onToggle={() => setLogo({ all_slides: !form.logo.all_slides })}
                label="Show on all slides"
                help="When off, the logo sits on the cover and closing slides only."
              />
            </div>
            <div className="grid gap-4 @2xl:grid-cols-3">
              <Field id="logo-corner" label="Corner">
                <Select className="w-full" value={form.logo.corner} disabled={off} onChange={(e) => setLogo({ corner: e.target.value as FeatureState["logo"]["corner"] })}>
                  {opts(LOGO_CORNERS).map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field id="logo-size" label="Size">
                <Select className="w-full" value={form.logo.size} disabled={off} onChange={(e) => setLogo({ size: e.target.value as FeatureState["logo"]["size"] })}>
                  {opts(SIZES).map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field
                id="logo-opacity"
                error={f.fieldErrors.opacity}
                label={
                  <span className="flex items-baseline justify-between gap-2">
                    <span>Opacity</span>
                    <span aria-hidden="true" className="font-mono text-xs font-normal text-muted tabular-nums">
                      {form.logo.opacity.toFixed(2)}
                    </span>
                  </span>
                }
              >
                <input
                  type="range"
                  min={0.6}
                  max={1}
                  step={0.05}
                  value={form.logo.opacity}
                  disabled={off}
                  onChange={(e) => setLogo({ opacity: Math.round(Number.parseFloat(e.target.value) * 100) / 100 })}
                  className="h-(--control) w-full accent-accent"
                />
              </Field>
            </div>
            <p className="text-meta text-subtle">Default: {logoText(defaults.logo)}.</p>
          </DisclosureRow>
        </FeatureGroup>

        <FeatureGroup
          id="performance"
          title={
            <>
              {FEATURE_LABELS.performance_loop} <KeyName>performance_loop</KeyName>
            </>
          }
          description="Learns from the reach you log on the Week screen."
        >
          <SwitchRow
            id="perf-enabled"
            label="Performance ranking enabled"
            description="Rank topics and formats by logged reach once enough posts are in."
            def={defaults.performance_loop.enabled}
            on={form.performance_loop.enabled}
            dirty={form.performance_loop.enabled !== saved.performance_loop.enabled}
            disabled={off}
            onToggle={() => set({ performance_loop: { ...form.performance_loop, enabled: !form.performance_loop.enabled } })}
          />
          <div className="grid gap-4 px-4 py-4 @2xl:grid-cols-2 @2xl:gap-x-6 @2xl:gap-y-0 @2xl:px-6">
            <Field
              id="perf-min-posts"
              className={NUMBER_FIELD}
              error={f.fieldErrors.min_posts}
              help={`Posts with reach logged before ranking starts. Default: ${defaults.performance_loop.min_posts}.`}
              label={
                <>
                  Minimum logged posts <KeyName>min_posts</KeyName>
                </>
              }
            >
              <TextInput type="number" inputMode="numeric" min={1} step={1} className="max-w-40" value={f.minPostsInput} disabled={off} onChange={(e) => f.setMinPostsInput(e.target.value)} />
            </Field>
            <Field
              id="perf-min-group"
              className={NUMBER_FIELD}
              error={f.fieldErrors.min_group}
              help={`Posts a topic and format pair needs before it is ranked. Default: ${defaults.performance_loop.min_group}.`}
              label={
                <>
                  Minimum posts per topic/format group <KeyName>min_group</KeyName>
                </>
              }
            >
              <TextInput type="number" inputMode="numeric" min={1} step={1} className="max-w-40" value={f.minGroupInput} disabled={off} onChange={(e) => f.setMinGroupInput(e.target.value)} />
            </Field>
          </div>
        </FeatureGroup>

        <SaveBar f={f} barRef={barRef} />
        <div className="-mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-1">
          <p className="min-w-0 flex-1 basis-56 text-meta text-subtle">Reset puts every feature back to its default and saves straight away.</p>
          <Button type="button" variant="secondary" size="sm" icon="rotate-ccw" loading={f.busy === "reset"} disabled={off} onClick={f.reset}>
            Reset to defaults
          </Button>
        </div>
      </form>
    </section>
  );
}
