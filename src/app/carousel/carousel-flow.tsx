"use client";

import { useState, type ReactNode } from "react";
import { Alert, Button, Card, Checkbox, Field, RadioCards, Select, StatusText, TextInput, focusRingOffset as focusRing } from "@/components/ui";
import { apiJson, apiRaw, downloadBlob, errorText, todayLocal, type ResponseOf } from "@/lib/client/api";
import { useAction, useMountLoad } from "@/lib/client/use-action";
import { PLATFORM_LABELS } from "@/lib/client/parsers";
import { CARDS as CARD_IDS, CORNERS as CORNER_IDS, PADDINGS as PADDING_IDS, type Card as CardStyle, type Corner, type Padding } from "@/lib/deck/styling";
import { DEFAULT_THEME, HEX_RE, THEME_NAMES, THEMES as THEME_PALETTES, type Colors as Palette, type ThemeName } from "@/lib/deck/themes";
import { PLATFORMS, type Channel } from "@/lib/schemas/enums";

type Slide = { type: string; title: string; body: string };
const opts = <V extends string>(values: readonly V[], labels: string) => {
  const names = labels.split("|");
  return values.map((value, i) => ({ value, label: names[i] }));
};
const THEMES = opts(THEME_NAMES, "Clean light|Dark tech|Warm paper").map((o) => {
  const p = THEME_PALETTES[o.value];
  return { ...o, swatch: [p.bg, p.text, p.accent] };
});
const CORNERS = opts(CORNER_IDS, "Square|Rounded|Very rounded");
const CARDS = opts(CARD_IDS, "Flat|Outlined|Shadow");
const PADDINGS = opts(PADDING_IDS, "Small|Medium|Large");
const CHANNELS = PLATFORMS.map((value) => ({ value, label: PLATFORM_LABELS[value] }));
const oneOf = <V extends string>(list: readonly V[], v: unknown, fallback: V): V => list.find((item) => item === v) ?? fallback;
const field = (v: unknown, key: string): unknown => (v !== null && typeof v === "object" ? (v as Record<string, unknown>)[key] : undefined);
const COLOR_FIELDS = [["bg", "Background"], ["text", "Text"], ["accent", "Accent"], ["muted", "Muted text"]] as const;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SHADOW = "0 20px 45px -12px rgba(0, 0, 0, 0.55), 0 6px 16px rgba(0, 0, 0, 0.35)";

const errText = (d: unknown) => errorText(d, "Something went wrong.");
const str = (v: unknown) => (typeof v === "string" ? v : null);

type Opt<V extends string> = { value: V; label: string; swatch?: string[] };
function Radios<V extends string>(p: { legend: string; name: string; options: Opt<V>[]; value: V; onChange: (v: V) => void; disabled?: boolean }) {
  return (
    <fieldset className="min-w-0">
      <legend className="text-xs font-medium uppercase tracking-wider text-muted">{p.legend}</legend>
      <RadioCards look="card" className="mt-2 flex flex-wrap gap-2" {...p} />
    </fieldset>
  );
}

function Section({ id, title, side, children }: { id: string; title: string; side?: ReactNode; children: ReactNode }) {
  const h = <h2 id={id} className="text-base font-semibold text-foreground">{title}</h2>;
  return (
    <Card as="section" aria-labelledby={id} pad="p-5">
      {side ? <div className="flex flex-wrap items-center justify-between gap-2">{h}{side}</div> : h}
      {children}
    </Card>
  );
}

type CarouselFlowProps = { initialDate?: string; initialTopic?: string; initialAngle?: string; initialFormat?: string };

export default function CarouselFlow({ initialDate = "", initialTopic = "", initialAngle = "", initialFormat = "" }: CarouselFlowProps) {
  const [loaded, setLoaded] = useState(false);
  const [render, setRender] = useState(false);
  const [icons, setIcons] = useState(false);
  const [logoOn, setLogoOn] = useState(false);
  const [theme, setTheme] = useState<ThemeName>("clean-light");
  const [corner, setCorner] = useState<Corner>("rounded");
  const [card, setCard] = useState<CardStyle>("flat");
  const [padding, setPadding] = useState<Padding>("medium");
  const [saveMsg, setSaveMsg] = useState("");
  const [date, setDate] = useState("");
  const [topic, setTopic] = useState(initialTopic);
  const [angle, setAngle] = useState(initialAngle);
  const [channel, setChannel] = useState<Channel>("linkedin");
  const [colors, setColors] = useState<Record<string, string>>({ bg: "", text: "", accent: "", muted: "" });
  const [slides, setSlides] = useState<Slide[]>([]);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [deckPath, setDeckPath] = useState("");
  const [deckNote, setDeckNote] = useState("");
  const [files, setFiles] = useState<string[]>([]);
  const [renderNote, setRenderNote] = useState("");
  const [exportFormat, setExportFormat] = useState<"zip" | "json">("zip");
  const [exportNote, setExportNote] = useState("");
  const [exportError, setExportError] = useState("");
  const [exported, setExported] = useState<Partial<ResponseOf<"POST /api/export/deck">> | null>(null);
  const [q, setQ] = useState("");
  const [names, setNames] = useState<string[]>([]);
  const [iconNote, setIconNote] = useState("");
  const [logo, setLogo] = useState<{ present: boolean; kind: string | null }>({ present: false, kind: null });
  const [logoMsg, setLogoMsg] = useState("");

  const { busy, error, setError, run } = useAction<"save" | "deck" | "render" | "export" | "logo">();
  const isBusy = busy !== "";
  const { busy: iconBusy, run: runIcons } = useAction<"icons">();

  async function loadLogo() {
    const l = await apiJson("GET /api/logo");
    if (l.ok) setLogo({ present: l.data.present === true, kind: l.data.kind ?? null });
  }

  useMountLoad(async () => {
    const f = await apiJson("GET /api/features");
    setDate(DATE_RE.test(initialDate) ? initialDate : todayLocal());
    if (f.ok && Array.isArray(f.data)) {
      const rows = f.data;
      const get = (k: string) => rows.find((r) => r.key === k)?.currentValue;
      setRender(get("carousel_render") === true);
      setIcons(get("icons") === true);
      setLogoOn(field(get("logo"), "enabled") === true);
      setTheme(oneOf(THEME_NAMES, get("theme"), "clean-light"));
      const s = get("styling");
      setCorner(oneOf(CORNER_IDS, field(s, "corner"), "rounded"));
      setCard(oneOf(CARD_IDS, field(s, "card"), "flat"));
      setPadding(oneOf(PADDING_IDS, field(s, "padding"), "medium"));
    }
    await loadLogo();
    setLoaded(true);
  }, [initialDate]);

  const styling = { corner, card, padding };
  const saveSwitches = () =>
    run("save", async () => {
      setSaveMsg("");
      const body = { carousel_render: render, icons, logo: { enabled: logoOn }, theme, styling };
      const r = await apiJson("PATCH /api/features", { body });
      if (!r.ok) setError(errText(r.data));
      else setSaveMsg("Saved. If a switch looks unchanged on the next step, reload the page.");
    });

  const badColors = COLOR_FIELDS.filter(([k]) => colors[k] !== "" && !HEX_RE.test(colors[k]));

  async function makeSlides(e: React.FormEvent) {
    e.preventDefault();
    if (badColors.length > 0) return;
    await run("deck", async () => {
      setSlides([]);
      setActiveSlideIdx(0);
      setDeckPath("");
      setDeckNote("");
      setFiles([]);
      setRenderNote("");
      const overrides = Object.fromEntries(Object.entries(colors).filter(([, v]) => v !== ""));
      const body = { date, topic, angle, channel, theme, styling, iconsOn: icons, logoOn, colors: overrides };
      const r = await apiJson("POST /api/deck", { body });
      if (!r.ok) return setError(errText(r.data));
      const d = r.data;
      if (d.skipped === true) return setDeckNote("Rendering is off. Turn it on to make slides.");
      if ("error" in d && typeof d.error === "string") {
        const errs = Array.isArray(d.errors) ? d.errors.join(" ") : "";
        return setError(`${d.error} ${errs}`.trim());
      }
      if (!("deck" in d)) return;
      setSlides(d.deck.slides);
      setActiveSlideIdx(0);
      setDeckPath(String(d.path ?? ""));
    });
  }

  const renderImages = () =>
    run("render", async () => {
      setFiles([]);
      setRenderNote("");
      const r = await apiJson("POST /api/render", { body: { date, channel } });
      if (!r.ok) return setError(errText(r.data));
      if (r.data.skipped === true) return setRenderNote("Rendering is off. Turn it on to make slide images.");
      setFiles(r.data.files ?? []);
    });

  async function exportDeckFiles() {
    if (!date) return;
    await run("export", async () => {
      setExportError("");
      setExportNote("");
      setExported(null);
      const zip = exportFormat === "zip";
      const r = await apiRaw("/api/export/deck", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ date, channel, ...(zip ? { format: "zip" } : {}) }),
      });
      if (!r.ok || !r.res) return setExportError(errText(r.data));
      const name = `${date}-${channel}-deck.zip`;
      if (zip) {
        const blob = await r.res.blob().catch(() => null);
        if (!blob) return setExportError("Could not reach the app. Is it still running?");
        downloadBlob(blob, name, { revokeDelayMs: 1000 });
        return setExportNote(`Downloaded ${name}.`);
      }
      setExported((await r.res.json().catch(() => ({}))) as Partial<ResponseOf<"POST /api/export/deck">>);
      setExportNote("Exported deck metadata (JSON).");
    });
  }

  async function searchIcons(e: React.FormEvent) {
    e.preventDefault();
    await runIcons("icons", async () => {
      setIconNote("");
      const r = await apiJson("GET /api/icons", { query: { q } });
      if (!r.ok) return setIconNote(errText(r.data));
      const list = r.data.names ?? [];
      setNames(list);
      if (list.length === 0) setIconNote("No icons match that search.");
    });
  }

  async function uploadLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const form = new FormData();
    form.append("file", file);
    const r = await run(
      "logo",
      async () => {
        setLogoMsg("");
        const res = await apiJson("POST /api/logo", { body: form });
        setLogoMsg(res.ok ? (str(res.data.message) ?? "") : errText(res.data));
        return res;
      },
      { clear: false },
    );
    if (r?.ok) await loadLogo();
  }

  const sampleSlides: Slide[] = [
    {
      type: "hook",
      title: angle.trim() || "Why repeatable systems beat bursts of inspiration",
      body: topic.trim()
        ? `Topic: ${topic.trim()}\nSwipe through to see the framework.`
        : "A clean 4:5 editorial frame updates live as you adjust theme, corners, card style, padding, and hex overrides.",
    },
    { type: "point", title: "1. Start with one sharp angle", body: "Focused decks keep one idea per slide so readers scan effortlessly on mobile." },
    {
      type: "cta",
      title: "Save this framework for your next post",
      body: `Formatted for ${CHANNELS.find((c) => c.value === channel)?.label ?? "Facebook"} 4:5 portrait export.`,
    },
  ];
  const isSample = slides.length === 0;
  const displaySlides = isSample ? sampleSlides : slides;
  const safeSlideIdx = Math.min(Math.max(0, activeSlideIdx), displaySlides.length - 1);
  const currentSlide = displaySlides[safeSlideIdx];
  const lastIdx = displaySlides.length - 1;
  const navBtn = (label: string, step: (i: number) => number, disabled: boolean) =>
    ({ type: "button", variant: "secondary-38-offset", "aria-label": label, onClick: () => setActiveSlideIdx(step), disabled }) as const;

  const basePalette = THEME_PALETTES[theme] ?? THEME_PALETTES[DEFAULT_THEME];
  const pick = (k: keyof Palette) => (HEX_RE.test(colors[k]) ? colors[k] : basePalette[k]);
  const pc: Palette = { bg: pick("bg"), text: pick("text"), accent: pick("accent"), muted: pick("muted") };
  const radiusClass = corner === "square" ? "rounded-none" : corner === "very-rounded" ? "rounded-3xl" : "rounded-xl";
  const paddingClass = padding === "small" ? "p-4" : padding === "large" ? "p-8" : "p-6";
  const cardStyleObj: React.CSSProperties = {
    backgroundColor: pc.bg,
    color: pc.text,
    border: card === "outlined" ? `2px solid ${pc.accent}` : "1px solid transparent",
    boxShadow: card === "shadow" ? SHADOW : "none",
  };
  const switches = [
    [render, setRender, "Carousel rendering on"],
    [icons, setIcons, "Icons on"],
    [logoOn, setLogoOn, "Logo on"],
  ] as const;
  const textField = (id: string, label: string, value: string, set: (v: string) => void, placeholder: string) => (
    <Field id={id} label={label} look="block-mb">
      <TextInput look="offset" id={id} value={value} maxLength={300} onChange={(e) => set(e.target.value)} placeholder={placeholder} />
    </Field>
  );

  return (
    <div className="mt-6 flex flex-col gap-6">
      {(initialFormat === "carousel" || initialTopic !== "" || initialAngle !== "") && (
        <Alert mode="bare" role="status" tone="accent" pad="px-4 py-3">
          Prefilled from your selected carousel angle.
        </Alert>
      )}
      <Alert mode="live" pad="px-4 py-3">
        {error}
      </Alert>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <div className="flex flex-col gap-6 lg:col-span-7">
          <Section id="sw" title="1. Switches and look" side={<span className="text-xs text-muted">Saved defaults</span>}>
            {loaded && !render && (
              <Alert mode="bare" role="note" tone="warning" className="mt-3" pad="px-3 py-2.5">
                Rendering is off. Turn it on to make slide images.
              </Alert>
            )}
            <div className="mt-4 flex flex-col gap-4">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {switches.map(([checked, set, label]) => (
                  <Checkbox key={label} look="card" box="plain" checked={checked} disabled={!loaded} onChange={(e) => set(e.target.checked)}>
                    {label}
                  </Checkbox>
                ))}
              </div>
              <Radios legend="Theme" name="theme" options={THEMES} value={theme} onChange={setTheme} disabled={!loaded} />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Radios legend="Corners" name="corner" options={CORNERS} value={corner} onChange={setCorner} disabled={!loaded} />
                <Radios legend="Card style" name="card" options={CARDS} value={card} onChange={setCard} disabled={!loaded} />
              </div>
              <Radios legend="Padding" name="padding" options={PADDINGS} value={padding} onChange={setPadding} disabled={!loaded} />
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button type="button" variant="primary-offset" onClick={saveSwitches} disabled={isBusy || !loaded}>
                  {busy === "save" ? "Saving..." : "Save these choices"}
                </Button>
                <StatusText ink="success">{saveMsg}</StatusText>
              </div>
            </div>
          </Section>

          <Section id="dk" title="2. Make the slides">
            <form onSubmit={makeSlides} className="mt-4 flex flex-col gap-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <Field id="c-date" label="Date" look="block-mb">
                    <TextInput look="offset" id="c-date" type="date" value={date} disabled={!loaded} onChange={(e) => setDate(e.target.value)} />
                  </Field>
                </div>
                <div className="sm:col-span-2">
                  {textField("c-topic", "Topic", topic, setTopic, "e.g. Shipping AI workflows locally")}
                </div>
              </div>
              <div>{textField("c-angle", "Angle title", angle, setAngle, "e.g. 5 lessons from building without cloud lock-in")}</div>
              <Radios legend="Channel" name="channel" options={CHANNELS} value={channel} onChange={setChannel} />
              <fieldset className="min-w-0 pt-1">
                <legend className="text-xs font-medium uppercase tracking-wider text-muted">Colour overrides (optional, like #1a2b3c)</legend>
                <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {COLOR_FIELDS.map(([k, label]) => {
                    const invalid = colors[k] !== "" && !HEX_RE.test(colors[k]);
                    return (
                      <div key={k}>
                        <Field id={`c-${k}`} label={label} look="block-mb-plain">
                          <div className="flex items-center gap-2">
                            <span aria-hidden="true" className="h-9 w-9 shrink-0 rounded-md border border-border-strong" style={{ backgroundColor: pc[k] }} />
                            <TextInput
                              look="offset"
                              append="font-mono"
                              id={`c-${k}`}
                              value={colors[k]}
                              maxLength={7}
                              placeholder={basePalette[k]}
                              aria-invalid={invalid}
                              aria-describedby={invalid ? `c-${k}-err` : undefined}
                              onChange={(e) => setColors({ ...colors, [k]: e.target.value })}
                            />
                          </div>
                        </Field>
                        {invalid && (
                          <p id={`c-${k}-err`} className="mt-1 text-xs text-danger-text">
                            Use six characters after the #, like #1a2b3c.
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </fieldset>
              <div className="pt-1">
                <Button type="submit" variant="primary-offset" disabled={isBusy || !loaded || !topic.trim() || !angle.trim() || badColors.length > 0}>
                  {busy === "deck" ? "Making slides..." : "Make the slides"}
                </Button>
              </div>
            </form>

            <StatusText className="mt-3">{deckNote}</StatusText>

            {slides.length > 0 && (
              <div className="mt-4 border-t border-border pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted">
                    Saved on this computer: <span className="font-mono text-foreground">content/{deckPath}</span>
                  </p>
                  <span className="text-xs text-success-text">{slides.length} slides ready</span>
                </div>
                <ol className="mt-3 flex flex-col gap-2.5">
                  {slides.map((s, i) => (
                    <li key={i}>
                      <button
                        type="button"
                        onClick={() => setActiveSlideIdx(i)}
                        className={`w-full rounded-lg border p-3 text-left transition-colors ${focusRing} ${
                          i === safeSlideIdx ? "border-accent bg-accent-soft" : "border-border-strong bg-background hover:border-accent/60"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-medium uppercase tracking-wider text-muted">
                            Slide {i + 1} ({s.type})
                          </p>
                          {i === safeSlideIdx && (
                            <span className="rounded bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent-text">Previewing</span>
                          )}
                        </div>
                        <p className="mt-1 font-medium text-foreground">{s.title}</p>
                        {s.body && <p className="mt-1 whitespace-pre-line text-sm text-muted">{s.body}</p>}
                      </button>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </Section>

          <Section id="rd" title="3. Render images">
            <p className="mt-1 text-sm text-muted">Uses the saved deck for the date and channel above.</p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button type="button" variant="primary-offset" onClick={renderImages} disabled={isBusy || !loaded}>
                {busy === "render" ? "Rendering..." : "Render images"}
              </Button>
              <div className="flex flex-wrap items-center gap-2">
                <Field id="export-format" label="Export format" look="sr-only">
                  <Select look="offset-auto" id="export-format" value={exportFormat} onChange={(e) => setExportFormat(e.target.value as "zip" | "json")} disabled={isBusy}>
                    <option value="zip">ZIP (PNGs + PDF + alt.txt)</option>
                    <option value="json">JSON metadata</option>
                  </Select>
                </Field>
                <Button type="button" variant="secondary-38-offset" onClick={exportDeckFiles} disabled={isBusy || !date}>
                  {busy === "export" ? "Exporting..." : "Export Deck"}
                </Button>
              </div>
            </div>
            <StatusText className="mt-3">{renderNote}</StatusText>
            <Alert mode="bare" className="mt-2" pad="px-3 py-2">
              {exportError}
            </Alert>
            {exportNote && (
              <StatusText className="mt-2" ink="success">
                {exportNote}
              </StatusText>
            )}
            {exported && (
              <div className="mt-3 rounded-lg border border-border bg-background p-3 text-sm">
                <p className="font-medium text-foreground">Deck export summary</p>
                <ul className="mt-1 list-disc pl-5 text-muted">
                  {str(exported.deckPath) && <li>Deck JSON: content/{str(exported.deckPath)}</li>}
                  <li>PNG slides: {Array.isArray(exported.pngs) ? exported.pngs.length : 0}</li>
                  <li>PDF: {str(exported.pdf) ? `content/${str(exported.pdf)}` : "None"}</li>
                  <li>Alt text file: {str(exported.altPath) ? `content/${str(exported.altPath)}` : "Generated from slides"}</li>
                </ul>
                {str(exported.altText) && (
                  <pre className="mt-2 whitespace-pre-wrap break-words rounded-md border border-border bg-surface p-2.5 text-xs text-foreground">
                    {str(exported.altText)}
                  </pre>
                )}
              </div>
            )}
            {files.length > 0 && (
              <div className="mt-3 rounded-lg border border-success-border bg-success-bg p-3">
                <p className="text-sm text-muted">
                  The images are saved on this computer, in the folder shown below. The browser cannot open them from
                  here, so open that folder in File Explorer.
                </p>
                <ul className="mt-2 list-disc break-all pl-5 font-mono text-xs text-success-text">
                  {files.map((f) => (
                    <li key={f}>content/{f}</li>
                  ))}
                </ul>
              </div>
            )}
          </Section>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <Section id="ic" title="4. Icon finder">
              <p className="mt-1 text-xs text-muted">Shows icon names only. Use the name in a slide.</p>
              <form onSubmit={searchIcons} className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
                <Field id="i-q" label="Search icons" look="block-mb" wrap="flex-1">
                  <TextInput look="offset" id="i-q" value={q} maxLength={60} onChange={(e) => setQ(e.target.value)} />
                </Field>
                <Button type="submit" variant="secondary-38-offset" disabled={iconBusy !== ""}>
                  {iconBusy ? "Searching..." : "Search"}
                </Button>
              </form>
              <StatusText className="mt-2" size="xs">
                {iconNote}
              </StatusText>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {names.map((n) => (
                  <Button key={n} type="button" variant="secondary-38-offset" append="px-2.5 py-1 text-xs" onClick={() => setQ(n)}>
                    {n}
                  </Button>
                ))}
              </div>
            </Section>

            <Section id="lg" title="5. Logo">
              <p className="mt-2 text-sm text-foreground">
                {logo.present ? (
                  <span className="inline-flex items-center gap-1.5 text-success-text">A {String(logo.kind).toUpperCase()} logo is in place.</span>
                ) : (
                  <span className="text-muted">No logo yet.</span>
                )}
              </p>
              <Field id="l-file" label="Choose a PNG or SVG file (up to 2 MB)" look="block" labelClassName="mt-3">
                <input
                  id="l-file"
                  type="file"
                  accept=".png,.svg"
                  onChange={uploadLogo}
                  disabled={isBusy}
                  className={`mt-1.5 block w-full text-xs text-muted file:mr-3 file:min-h-[34px] file:rounded-md file:border file:border-border-strong file:bg-background file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-foreground hover:file:bg-surface-elevated ${focusRing}`}
                />
              </Field>
              <p className="mt-2 text-xs text-muted">Uploading a new logo replaces the old one.</p>
              <StatusText className="mt-2" size="xs" ink="foreground">
                {logoMsg}
              </StatusText>
            </Section>
          </div>
        </div>

        <aside aria-label="Live 4:5 slide preview" className="lg:sticky lg:top-6 lg:col-span-5">
          <Card pad="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-foreground">Live 4:5 Slide Preview</h2>
                <p className="text-xs text-muted">Updates in real time from your theme &amp; styling controls</p>
              </div>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                  isSample ? "border-border bg-background text-muted" : "border-success-border bg-success-bg text-success-text"
                }`}
              >
                {isSample ? "Sample preview" : "Generated deck"}
              </span>
            </div>

            <div className="mt-4 flex items-center justify-center rounded-xl border border-border bg-background p-4 sm:p-6">
              <div
                className={`flex aspect-[4/5] w-full max-w-[340px] flex-col justify-between transition-all duration-200 ${radiusClass} ${paddingClass}`}
                style={cardStyleObj}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider" style={{ borderColor: pc.accent, color: pc.accent }}>
                    {currentSlide.type}
                  </span>
                  <div className="flex items-center gap-2">
                    {logoOn && (
                      <span className="rounded border px-1.5 py-0.5 text-[10px] font-medium uppercase" style={{ borderColor: `${pc.muted}55`, color: pc.muted }}>
                        {logo.present && logo.kind ? `${String(logo.kind).toUpperCase()} Logo` : "Logo"}
                      </span>
                    )}
                    <span className="font-mono text-[11px]" style={{ color: pc.muted }}>
                      {safeSlideIdx + 1}/{displaySlides.length}
                    </span>
                  </div>
                </div>

                <div className="my-auto py-3">
                  <div className="mb-3 h-1 w-10 rounded-full" style={{ backgroundColor: pc.accent }} />
                  <h3 className="text-lg font-bold leading-snug tracking-tight sm:text-xl">{currentSlide.title}</h3>
                  {currentSlide.body && (
                    <p className="mt-3 whitespace-pre-line text-xs leading-relaxed sm:text-sm" style={{ color: pc.muted }}>
                      {currentSlide.body}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between border-t pt-3 text-[11px]" style={{ borderColor: `${pc.muted}33`, color: pc.muted }}>
                  <span className="capitalize">{channel}</span>
                  <div className="flex items-center gap-1" aria-hidden="true">
                    {displaySlides.map((_, idx) => (
                      <span
                        key={idx}
                        className="h-1.5 rounded-full transition-all"
                        style={{
                          width: idx === safeSlideIdx ? "14px" : "6px",
                          backgroundColor: idx === safeSlideIdx ? pc.accent : `${pc.muted}55`,
                        }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between gap-2">
              <Button {...navBtn("Previous slide", (i) => Math.max(0, i - 1), safeSlideIdx === 0)}>Prev slide</Button>
              <span className="font-mono text-xs text-muted">
                Slide {safeSlideIdx + 1} of {displaySlides.length}
              </span>
              <Button {...navBtn("Next slide", (i) => Math.min(lastIdx, i + 1), safeSlideIdx >= lastIdx)}>Next slide</Button>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-2 border-t border-border pt-4 text-xs sm:grid-cols-4">
              {Object.entries({ Theme: theme, Corners: corner, Card: card, Padding: padding }).map(([term, val]) => (
                <div key={term} className="rounded-md bg-background px-2.5 py-2">
                  <dt className="text-xs uppercase tracking-wider text-muted">{term}</dt>
                  <dd className="mt-0.5 truncate font-medium text-foreground">{val}</dd>
                </div>
              ))}
            </dl>
          </Card>
        </aside>
      </div>
    </div>
  );
}
