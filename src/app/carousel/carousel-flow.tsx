"use client";

import { useEffect, useState } from "react";

type Row = { key: string; currentValue: unknown };
type Slide = { type: string; title: string; body: string };
type Json = Record<string, unknown>;

const THEMES = [
  { id: "clean-light", label: "Clean light", swatch: ["#ffffff", "#111111", "#2563eb"] },
  { id: "dark-tech", label: "Dark tech", swatch: ["#0b1220", "#f5f7fa", "#4fd1c5"] },
  { id: "warm-paper", label: "Warm paper", swatch: ["#f7f1e3", "#2b2118", "#c2410c"] },
];
const THEME_PALETTES: Record<string, { bg: string; text: string; accent: string; muted: string }> = {
  "clean-light": { bg: "#ffffff", text: "#111111", accent: "#2563eb", muted: "#52525b" },
  "dark-tech": { bg: "#0b1220", text: "#f5f7fa", accent: "#4fd1c5", muted: "#94a3b8" },
  "warm-paper": { bg: "#f7f1e3", text: "#2b2118", accent: "#c2410c", muted: "#78685a" },
};
const CORNERS = [
  ["square", "Square"],
  ["rounded", "Rounded"],
  ["very-rounded", "Very rounded"],
];
const CARDS = [
  ["flat", "Flat"],
  ["outlined", "Outlined"],
  ["shadow", "Shadow"],
];
const PADDINGS = [
  ["small", "Small"],
  ["medium", "Medium"],
  ["large", "Large"],
];
const CHANNELS = [
  ["linkedin", "LinkedIn"],
  ["instagram", "Instagram"],
  ["facebook", "Facebook"],
];
const COLOR_FIELDS = [
  ["bg", "Background"],
  ["text", "Text"],
  ["accent", "Accent"],
  ["muted", "Muted text"],
] as const;
const HEX = /^#[0-9a-fA-F]{6}$/;

function todayLocal(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

async function call(url: string, method: string, body?: unknown): Promise<{ ok: boolean; data: Json }> {
  try {
    const res = await fetch(url, {
      method,
      headers: body === undefined || body instanceof FormData ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as Json;
    return { ok: res.ok, data };
  } catch {
    return { ok: false, data: { error: "Could not reach the app. Is it still running?" } };
  }
}

const errText = (d: Json) =>
  typeof d.error === "string" ? d.error : typeof d.message === "string" ? d.message : "Something went wrong.";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface";

function Radios({
  legend,
  name,
  options,
  value,
  onChange,
}: {
  legend: string;
  name: string;
  options: string[][];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="text-xs font-medium uppercase tracking-wider text-muted">{legend}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map(([id, label]) => {
          const active = value === id;
          return (
            <label
              key={id}
              className={`flex min-h-[38px] cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-sm transition-colors ${
                active
                  ? "border-accent bg-accent-soft text-foreground"
                  : "border-border-strong bg-background text-muted hover:border-accent/60 hover:text-foreground"
              }`}
            >
              <input
                type="radio"
                name={name}
                value={id}
                checked={active}
                onChange={() => onChange(id)}
                className="accent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              />
              {label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

type CarouselFlowProps = {
  initialDate?: string;
  initialTopic?: string;
  initialAngle?: string;
  initialFormat?: string;
};

export default function CarouselFlow({
  initialDate = "",
  initialTopic = "",
  initialAngle = "",
  initialFormat = "",
}: CarouselFlowProps) {
  // Switches
  const [loaded, setLoaded] = useState(false);
  const [render, setRender] = useState(false);
  const [icons, setIcons] = useState(false);
  const [logoOn, setLogoOn] = useState(false);
  const [theme, setTheme] = useState("clean-light");
  const [corner, setCorner] = useState("rounded");
  const [card, setCard] = useState("flat");
  const [padding, setPadding] = useState("medium");
  const [saveMsg, setSaveMsg] = useState("");

  // Deck form
  const [date, setDate] = useState("");
  const [topic, setTopic] = useState(initialTopic);
  const [angle, setAngle] = useState(initialAngle);
  const [channel, setChannel] = useState("linkedin");
  const [colors, setColors] = useState<Record<string, string>>({ bg: "", text: "", accent: "", muted: "" });
  const [slides, setSlides] = useState<Slide[]>([]);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [deckPath, setDeckPath] = useState("");
  const [deckNote, setDeckNote] = useState("");

  // Render
  const [files, setFiles] = useState<string[]>([]);
  const [renderNote, setRenderNote] = useState("");

  // Export deck
  const [exportFormat, setExportFormat] = useState<"zip" | "json">("zip");
  const [exportNote, setExportNote] = useState("");
  const [exportError, setExportError] = useState("");
  const [exportedDeck, setExportedDeck] = useState<{
    deckPath: string | null;
    rendersDir: string;
    pngs: string[];
    pdf: string | null;
    altPath: string | null;
    altText: string;
  } | null>(null);

  // Icons
  const [q, setQ] = useState("");
  const [names, setNames] = useState<string[]>([]);
  const [iconNote, setIconNote] = useState("");

  // Logo
  const [logo, setLogo] = useState<{ present: boolean; kind: string | null }>({ present: false, kind: null });
  const [logoMsg, setLogoMsg] = useState("");

  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    void (async () => {
      const f = await call("/api/features", "GET");
      setDate(DATE_RE.test(initialDate) ? initialDate : todayLocal());
      if (f.ok && Array.isArray(f.data)) {
        const rows = f.data as unknown as Row[];
        const get = (k: string) => rows.find((r) => r.key === k)?.currentValue;
        setRender(get("carousel_render") === true);
        setIcons(get("icons") === true);
        setLogoOn((get("logo") as { enabled?: boolean } | undefined)?.enabled === true);
        setTheme(String(get("theme") ?? "clean-light"));
        const s = (get("styling") ?? {}) as Record<string, string>;
        setCorner(s.corner ?? "rounded");
        setCard(s.card ?? "flat");
        setPadding(s.padding ?? "medium");
      }
      const l = await call("/api/logo", "GET");
      if (l.ok) setLogo({ present: l.data.present === true, kind: (l.data.kind as string | null) ?? null });
      setLoaded(true);
    })();
  }, [initialDate]);

  async function saveSwitches() {
    if (busy) return;
    setBusy("save");
    setError("");
    setSaveMsg("");
    const r = await call("/api/features", "PATCH", {
      carousel_render: render,
      icons,
      logo: { enabled: logoOn },
      theme,
      styling: { corner, card, padding },
    });
    setBusy("");
    if (!r.ok) setError(errText(r.data));
    else setSaveMsg("Saved. If a switch looks unchanged on the next step, reload the page.");
  }

  const badColors = COLOR_FIELDS.filter(([k]) => colors[k] !== "" && !HEX.test(colors[k]));

  async function makeSlides(e: React.FormEvent) {
    e.preventDefault();
    if (busy || badColors.length > 0) return;
    setBusy("deck");
    setError("");
    setSlides([]);
    setActiveSlideIdx(0);
    setDeckPath("");
    setDeckNote("");
    setFiles([]);
    setRenderNote("");
    const overrides: Record<string, string> = {};
    for (const [k] of COLOR_FIELDS) if (colors[k] !== "") overrides[k] = colors[k];
    const r = await call("/api/deck", "POST", {
      date,
      topic,
      angle,
      channel,
      theme,
      styling: { corner, card, padding },
      iconsOn: icons,
      logoOn,
      colors: overrides,
    });
    setBusy("");
    if (!r.ok) return setError(errText(r.data));
    if (r.data.skipped === true) return setDeckNote("Rendering is off. Turn it on to make slides.");
    if (typeof r.data.error === "string") {
      const errs = Array.isArray(r.data.errors) ? (r.data.errors as string[]).join(" ") : "";
      return setError(`${r.data.error} ${errs}`.trim());
    }
    const deck = r.data.deck as { slides: Slide[] };
    setSlides(deck.slides);
    setActiveSlideIdx(0);
    setDeckPath(String(r.data.path ?? ""));
  }

  async function renderImages() {
    if (busy) return;
    setBusy("render");
    setError("");
    setFiles([]);
    setRenderNote("");
    const r = await call("/api/render", "POST", { date, channel });
    setBusy("");
    if (!r.ok) return setError(errText(r.data));
    if (r.data.skipped === true) return setRenderNote("Rendering is off. Turn it on to make slide images.");
    setFiles((r.data.files as string[]) ?? []);
  }

  async function exportDeckFiles() {
    if (busy || !date) return;
    setBusy("export");
    setError("");
    setExportError("");
    setExportNote("");
    setExportedDeck(null);
    try {
      const res = await fetch("/api/export/deck", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          date,
          channel,
          ...(exportFormat === "zip" ? { format: "zip" } : {}),
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as Json;
        setBusy("");
        const msg = errText(data);
        setExportError(msg);
        setError(msg);
        return;
      }

      if (exportFormat === "zip") {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${date}-${channel}-deck.zip`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setBusy("");
        setExportNote(`Downloaded ${date}-${channel}-deck.zip.`);
        return;
      }

      const data = (await res.json().catch(() => ({}))) as Json;
      setBusy("");
      setExportedDeck({
        deckPath: typeof data.deckPath === "string" ? data.deckPath : null,
        rendersDir: typeof data.rendersDir === "string" ? data.rendersDir : "",
        pngs: Array.isArray(data.pngs) ? (data.pngs as string[]) : [],
        pdf: typeof data.pdf === "string" ? data.pdf : null,
        altPath: typeof data.altPath === "string" ? data.altPath : null,
        altText: typeof data.altText === "string" ? data.altText : "",
      });
      setExportNote("Exported deck metadata (JSON).");
    } catch {
      setBusy("");
      const msg = "Could not reach the app. Is it still running?";
      setExportError(msg);
      setError(msg);
    }
  }

  async function searchIcons(e: React.FormEvent) {
    e.preventDefault();
    setIconNote("");
    const r = await call(`/api/icons?q=${encodeURIComponent(q)}`, "GET");
    if (!r.ok) return setIconNote(errText(r.data));
    const list = (r.data.names as string[]) ?? [];
    setNames(list);
    if (list.length === 0) setIconNote("No icons match that search.");
  }

  async function uploadLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || busy) return;
    setBusy("logo");
    setLogoMsg("");
    const form = new FormData();
    form.append("file", file);
    const r = await call("/api/logo", "POST", form);
    setBusy("");
    setLogoMsg(errText(r.data));
    if (r.ok) {
      const l = await call("/api/logo", "GET");
      if (l.ok) setLogo({ present: l.data.present === true, kind: (l.data.kind as string | null) ?? null });
    }
  }

  // Live 4:5 preview computation
  const sampleSlides: Slide[] = [
    {
      type: "hook",
      title: angle.trim() || "Why repeatable systems beat bursts of inspiration",
      body: topic.trim()
        ? `Topic: ${topic.trim()}\nSwipe through to see the framework.`
        : "A clean 4:5 editorial frame updates live as you adjust theme, corners, card style, padding, and hex overrides.",
    },
    {
      type: "point",
      title: "1. Start with one sharp angle",
      body: "Focused decks keep one idea per slide so readers scan effortlessly on mobile.",
    },
    {
      type: "cta",
      title: "Save this framework for your next post",
      body: `Formatted for ${channel === "linkedin" ? "LinkedIn" : channel === "instagram" ? "Instagram" : "Facebook"} 4:5 portrait export.`,
    },
  ];
  const isSample = slides.length === 0;
  const displaySlides = isSample ? sampleSlides : slides;
  const safeSlideIdx = Math.min(Math.max(0, activeSlideIdx), displaySlides.length - 1);
  const currentSlide = displaySlides[safeSlideIdx];

  const basePalette = THEME_PALETTES[theme] ?? THEME_PALETTES["clean-light"];
  const previewColors = {
    bg: HEX.test(colors.bg) ? colors.bg : basePalette.bg,
    text: HEX.test(colors.text) ? colors.text : basePalette.text,
    accent: HEX.test(colors.accent) ? colors.accent : basePalette.accent,
    muted: HEX.test(colors.muted) ? colors.muted : basePalette.muted,
  };

  const radiusClass = corner === "square" ? "rounded-none" : corner === "very-rounded" ? "rounded-3xl" : "rounded-xl";
  const paddingClass = padding === "small" ? "p-4" : padding === "large" ? "p-8" : "p-6";
  const cardStyleObj: React.CSSProperties = {
    backgroundColor: previewColors.bg,
    color: previewColors.text,
    border: card === "outlined" ? `2px solid ${previewColors.accent}` : "1px solid transparent",
    boxShadow:
      card === "shadow"
        ? "0 20px 45px -12px rgba(0, 0, 0, 0.55), 0 6px 16px rgba(0, 0, 0, 0.35)"
        : "none",
  };

  const cardPanel = "rounded-xl border border-border bg-surface p-5";
  const btn = `min-h-[40px] rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`;
  const btn2 = `min-h-[38px] rounded-lg border border-border-strong bg-background px-3 py-2 text-sm font-medium text-foreground transition-colors hover:border-accent/60 hover:bg-surface-elevated disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`;
  const input = `min-h-[38px] w-full rounded-lg border border-border-strong bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted ${focusRing}`;

  return (
    <div className="mt-6 flex flex-col gap-6">
      {(initialFormat === "carousel" || initialTopic !== "" || initialAngle !== "") && (
        <p
          role="status"
          className="rounded-lg border border-accent/30 bg-accent-soft px-4 py-3 text-sm text-foreground"
        >
          Prefilled from your selected carousel angle.
        </p>
      )}
      <div role="alert" aria-live="assertive">
        {error && (
          <p className="rounded-lg border border-danger-border bg-danger-bg px-4 py-3 text-sm text-danger-text">{error}</p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left column: Controls, deck form, slide list, render/export, icons & logo */}
        <div className="flex flex-col gap-6 lg:col-span-7">
          <section aria-labelledby="sw" className={cardPanel}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="sw" className="text-base font-semibold text-foreground">
                1. Switches and look
              </h2>
              <span className="text-xs text-muted">Saved defaults</span>
            </div>

            {loaded && !render && (
              <p className="mt-3 rounded-lg border border-warning-border bg-warning-bg px-3 py-2.5 text-sm text-warning-text">
                Rendering is off. Turn it on to make slide images.
              </p>
            )}

            <div className="mt-4 flex flex-col gap-4">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <label className="flex min-h-[40px] cursor-pointer items-center gap-2.5 rounded-lg border border-border-strong bg-background px-3 py-2 text-sm text-foreground hover:border-accent/60">
                  <input
                    type="checkbox"
                    checked={render}
                    onChange={(e) => setRender(e.target.checked)}
                    className="h-4 w-4 accent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                  />
                  Carousel rendering on
                </label>
                <label className="flex min-h-[40px] cursor-pointer items-center gap-2.5 rounded-lg border border-border-strong bg-background px-3 py-2 text-sm text-foreground hover:border-accent/60">
                  <input
                    type="checkbox"
                    checked={icons}
                    onChange={(e) => setIcons(e.target.checked)}
                    className="h-4 w-4 accent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                  />
                  Icons on
                </label>
                <label className="flex min-h-[40px] cursor-pointer items-center gap-2.5 rounded-lg border border-border-strong bg-background px-3 py-2 text-sm text-foreground hover:border-accent/60">
                  <input
                    type="checkbox"
                    checked={logoOn}
                    onChange={(e) => setLogoOn(e.target.checked)}
                    className="h-4 w-4 accent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                  />
                  Logo on
                </label>
              </div>

              <fieldset className="min-w-0">
                <legend className="text-xs font-medium uppercase tracking-wider text-muted">Theme</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {THEMES.map((t) => {
                    const active = theme === t.id;
                    return (
                      <label
                        key={t.id}
                        className={`flex min-h-[38px] cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-sm transition-colors ${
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
                          onChange={() => setTheme(t.id)}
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

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Radios legend="Corners" name="corner" options={CORNERS} value={corner} onChange={setCorner} />
                <Radios legend="Card style" name="card" options={CARDS} value={card} onChange={setCard} />
              </div>
              <Radios legend="Padding" name="padding" options={PADDINGS} value={padding} onChange={setPadding} />

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button type="button" onClick={saveSwitches} disabled={busy !== "" || !loaded} className={btn}>
                  {busy === "save" ? "Saving..." : "Save these choices"}
                </button>
                <p role="status" className="text-sm text-success-text">
                  {saveMsg}
                </p>
              </div>
            </div>
          </section>

          <section aria-labelledby="dk" className={cardPanel}>
            <h2 id="dk" className="text-base font-semibold text-foreground">
              2. Make the slides
            </h2>
            <form onSubmit={makeSlides} className="mt-4 flex flex-col gap-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="c-date" className="mb-1 block text-xs font-medium text-muted">
                    Date
                  </label>
                  <input id="c-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={input} />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="c-topic" className="mb-1 block text-xs font-medium text-muted">
                    Topic
                  </label>
                  <input
                    id="c-topic"
                    value={topic}
                    maxLength={300}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder="e.g. Shipping AI workflows locally"
                    className={input}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="c-angle" className="mb-1 block text-xs font-medium text-muted">
                  Angle title
                </label>
                <input
                  id="c-angle"
                  value={angle}
                  maxLength={300}
                  onChange={(e) => setAngle(e.target.value)}
                  placeholder="e.g. 5 lessons from building without cloud lock-in"
                  className={input}
                />
              </div>

              <Radios legend="Channel" name="channel" options={CHANNELS} value={channel} onChange={setChannel} />

              <fieldset className="min-w-0 pt-1">
                <legend className="text-xs font-medium uppercase tracking-wider text-muted">
                  Colour overrides (optional, like #1a2b3c)
                </legend>
                <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {COLOR_FIELDS.map(([k, label]) => {
                    const invalid = colors[k] !== "" && !HEX.test(colors[k]);
                    return (
                      <div key={k}>
                        <label htmlFor={`c-${k}`} className="mb-1 block text-xs text-muted">
                          {label}
                        </label>
                        <div className="flex items-center gap-2">
                          <span
                            aria-hidden="true"
                            className="h-9 w-9 shrink-0 rounded-md border border-border-strong"
                            style={{ backgroundColor: HEX.test(colors[k]) ? colors[k] : previewColors[k] }}
                          />
                          <input
                            id={`c-${k}`}
                            value={colors[k]}
                            maxLength={7}
                            placeholder={basePalette[k]}
                            aria-invalid={invalid}
                            aria-describedby={invalid ? `c-${k}-err` : undefined}
                            onChange={(e) => setColors({ ...colors, [k]: e.target.value })}
                            className={`${input} font-mono`}
                          />
                        </div>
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
                <button
                  type="submit"
                  className={btn}
                  disabled={busy !== "" || topic.trim() === "" || angle.trim() === "" || badColors.length > 0}
                >
                  {busy === "deck" ? "Making slides..." : "Make the slides"}
                </button>
              </div>
            </form>

            <p role="status" className="mt-3 text-sm text-muted">
              {deckNote}
            </p>

            {slides.length > 0 && (
              <div className="mt-4 border-t border-border pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted">
                    Saved on this computer: <span className="font-mono text-foreground">content/{deckPath}</span>
                  </p>
                  <span className="text-xs text-success-text">{slides.length} slides ready</span>
                </div>
                <ol className="mt-3 flex flex-col gap-2.5">
                  {slides.map((s, i) => {
                    const selected = i === safeSlideIdx;
                    return (
                      <li key={i}>
                        <button
                          type="button"
                          onClick={() => setActiveSlideIdx(i)}
                          className={`w-full rounded-lg border p-3 text-left transition-colors ${focusRing} ${
                            selected
                              ? "border-accent bg-accent-soft"
                              : "border-border-strong bg-background hover:border-accent/60"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-medium uppercase tracking-wider text-muted">
                              Slide {i + 1} ({s.type})
                            </p>
                            {selected && (
                              <span className="rounded bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent-text">
                                Previewing
                              </span>
                            )}
                          </div>
                          <p className="mt-1 font-medium text-foreground">{s.title}</p>
                          {s.body && <p className="mt-1 whitespace-pre-line text-sm text-muted">{s.body}</p>}
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </div>
            )}
          </section>

          <section aria-labelledby="rd" className={cardPanel}>
            <h2 id="rd" className="text-base font-semibold text-foreground">
              3. Render images
            </h2>
            <p className="mt-1 text-sm text-muted">Uses the saved deck for the date and channel above.</p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button type="button" onClick={renderImages} disabled={busy !== ""} className={btn}>
                {busy === "render" ? "Rendering..." : "Render images"}
              </button>
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="export-format" className="sr-only">
                  Export format
                </label>
                <select
                  id="export-format"
                  value={exportFormat}
                  onChange={(e) => setExportFormat(e.target.value as "zip" | "json")}
                  disabled={busy !== ""}
                  className={`min-h-[38px] rounded-lg border border-border-strong bg-background px-3 py-2 text-sm text-foreground ${focusRing}`}
                >
                  <option value="zip">ZIP (PNGs + PDF + alt.txt)</option>
                  <option value="json">JSON metadata</option>
                </select>
                <button type="button" onClick={exportDeckFiles} disabled={busy !== "" || !date} className={btn2}>
                  {busy === "export" ? "Exporting..." : "Export Deck"}
                </button>
              </div>
            </div>
            <p role="status" className="mt-3 text-sm text-muted">
              {renderNote}
            </p>
            {exportError && (
              <p
                role="alert"
                className="mt-2 rounded-lg border border-danger-border bg-danger-bg px-3 py-2 text-sm text-danger-text"
              >
                {exportError}
              </p>
            )}
            {exportNote && (
              <p role="status" className="mt-2 text-sm text-success-text">
                {exportNote}
              </p>
            )}
            {exportedDeck && (
              <div className="mt-3 rounded-lg border border-border bg-background p-3 text-sm">
                <p className="font-medium text-foreground">Deck export summary</p>
                <ul className="mt-1 list-disc pl-5 text-muted">
                  {exportedDeck.deckPath && <li>Deck JSON: content/{exportedDeck.deckPath}</li>}
                  <li>PNG slides: {exportedDeck.pngs.length}</li>
                  <li>PDF: {exportedDeck.pdf ? `content/${exportedDeck.pdf}` : "None"}</li>
                  <li>
                    Alt text file: {exportedDeck.altPath ? `content/${exportedDeck.altPath}` : "Generated from slides"}
                  </li>
                </ul>
                {exportedDeck.altText && (
                  <pre className="mt-2 whitespace-pre-wrap break-words rounded-md border border-border bg-surface p-2.5 text-xs text-foreground">
                    {exportedDeck.altText}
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
          </section>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <section aria-labelledby="ic" className={cardPanel}>
              <h2 id="ic" className="text-base font-semibold text-foreground">
                4. Icon finder
              </h2>
              <p className="mt-1 text-xs text-muted">Shows icon names only. Use the name in a slide.</p>
              <form onSubmit={searchIcons} className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label htmlFor="i-q" className="mb-1 block text-xs font-medium text-muted">
                    Search icons
                  </label>
                  <input id="i-q" value={q} maxLength={60} onChange={(e) => setQ(e.target.value)} className={input} />
                </div>
                <button type="submit" className={btn2}>
                  Search
                </button>
              </form>
              <p role="status" className="mt-2 text-xs text-muted">
                {iconNote}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {names.map((n) => (
                  <button key={n} type="button" className={`${btn2} px-2.5 py-1 text-xs`} onClick={() => setQ(n)}>
                    {n}
                  </button>
                ))}
              </div>
            </section>

            <section aria-labelledby="lg" className={cardPanel}>
              <h2 id="lg" className="text-base font-semibold text-foreground">
                5. Logo
              </h2>
              <p className="mt-2 text-sm text-foreground">
                {logo.present ? (
                  <span className="inline-flex items-center gap-1.5 text-success-text">
                    A {String(logo.kind).toUpperCase()} logo is in place.
                  </span>
                ) : (
                  <span className="text-muted">No logo yet.</span>
                )}
              </p>
              <label htmlFor="l-file" className="mt-3 block text-xs font-medium text-muted">
                Choose a PNG or SVG file (up to 2 MB)
              </label>
              <input
                id="l-file"
                type="file"
                accept=".png,.svg"
                onChange={uploadLogo}
                disabled={busy !== ""}
                className={`mt-1.5 block w-full text-xs text-muted file:mr-3 file:min-h-[34px] file:rounded-md file:border file:border-border-strong file:bg-background file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-foreground hover:file:bg-surface-elevated ${focusRing}`}
              />
              <p className="mt-2 text-xs text-muted">Uploading a new logo replaces the old one.</p>
              <p role="status" className="mt-2 text-xs text-foreground">
                {logoMsg}
              </p>
            </section>
          </div>
        </div>

        {/* Right column: Live 4:5 Slide Preview Canvas */}
        <aside aria-label="Live 4:5 slide preview" className="lg:sticky lg:top-6 lg:col-span-5">
          <div className={cardPanel}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-foreground">Live 4:5 Slide Preview</h2>
                <p className="text-xs text-muted">Updates in real time from your theme &amp; styling controls</p>
              </div>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                  isSample
                    ? "border-border bg-background text-muted"
                    : "border-success-border bg-success-bg text-success-text"
                }`}
              >
                {isSample ? "Sample preview" : "Generated deck"}
              </span>
            </div>

            {/* 4:5 Editorial Stage */}
            <div className="mt-4 flex items-center justify-center rounded-xl border border-border bg-background p-4 sm:p-6">
              <div
                className={`flex aspect-[4/5] w-full max-w-[340px] flex-col justify-between transition-all duration-200 ${radiusClass} ${paddingClass}`}
                style={cardStyleObj}
              >
                {/* Slide top bar */}
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
                    style={{
                      backgroundColor: `${previewColors.accent}1f`,
                      color: previewColors.accent,
                    }}
                  >
                    {currentSlide.type}
                  </span>
                  <div className="flex items-center gap-2">
                    {logoOn && (
                      <span
                        className="rounded border px-1.5 py-0.5 text-[10px] font-medium uppercase"
                        style={{
                          borderColor: `${previewColors.muted}55`,
                          color: previewColors.muted,
                        }}
                      >
                        {logo.present && logo.kind ? `${String(logo.kind).toUpperCase()} Logo` : "Logo"}
                      </span>
                    )}
                    <span className="font-mono text-[11px]" style={{ color: previewColors.muted }}>
                      {safeSlideIdx + 1}/{displaySlides.length}
                    </span>
                  </div>
                </div>

                {/* Slide main body */}
                <div className="my-auto py-3">
                  <div className="mb-3 h-1 w-10 rounded-full" style={{ backgroundColor: previewColors.accent }} />
                  <h3 className="text-lg font-bold leading-snug tracking-tight sm:text-xl">{currentSlide.title}</h3>
                  {currentSlide.body && (
                    <p
                      className="mt-3 whitespace-pre-line text-xs leading-relaxed sm:text-sm"
                      style={{ color: previewColors.muted }}
                    >
                      {currentSlide.body}
                    </p>
                  )}
                </div>

                {/* Slide footer */}
                <div
                  className="flex items-center justify-between border-t pt-3 text-[11px]"
                  style={{ borderColor: `${previewColors.muted}33`, color: previewColors.muted }}
                >
                  <span className="capitalize">{channel}</span>
                  <div className="flex items-center gap-1" aria-hidden="true">
                    {displaySlides.map((_, idx) => (
                      <span
                        key={idx}
                        className="h-1.5 rounded-full transition-all"
                        style={{
                          width: idx === safeSlideIdx ? "14px" : "6px",
                          backgroundColor: idx === safeSlideIdx ? previewColors.accent : `${previewColors.muted}55`,
                        }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Prev / Next slide navigation */}
            <div className="mt-4 flex items-center justify-between gap-2">
              <button
                type="button"
                aria-label="Previous slide"
                onClick={() => setActiveSlideIdx((i) => Math.max(0, i - 1))}
                disabled={safeSlideIdx === 0}
                className={btn2}
              >
                Prev slide
              </button>
              <span className="font-mono text-xs text-muted">
                Slide {safeSlideIdx + 1} of {displaySlides.length}
              </span>
              <button
                type="button"
                aria-label="Next slide"
                onClick={() => setActiveSlideIdx((i) => Math.min(displaySlides.length - 1, i + 1))}
                disabled={safeSlideIdx >= displaySlides.length - 1}
                className={btn2}
              >
                Next slide
              </button>
            </div>

            {/* Active style tokens readout */}
            <dl className="mt-4 grid grid-cols-2 gap-2 border-t border-border pt-4 text-xs sm:grid-cols-4">
              <div className="rounded-md bg-background px-2.5 py-2">
                <dt className="text-xs uppercase tracking-wider text-muted">Theme</dt>
                <dd className="mt-0.5 truncate font-medium text-foreground">{theme}</dd>
              </div>
              <div className="rounded-md bg-background px-2.5 py-2">
                <dt className="text-xs uppercase tracking-wider text-muted">Corners</dt>
                <dd className="mt-0.5 truncate font-medium text-foreground">{corner}</dd>
              </div>
              <div className="rounded-md bg-background px-2.5 py-2">
                <dt className="text-xs uppercase tracking-wider text-muted">Card</dt>
                <dd className="mt-0.5 truncate font-medium text-foreground">{card}</dd>
              </div>
              <div className="rounded-md bg-background px-2.5 py-2">
                <dt className="text-xs uppercase tracking-wider text-muted">Padding</dt>
                <dd className="mt-0.5 truncate font-medium text-foreground">{padding}</dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>
    </div>
  );
}
