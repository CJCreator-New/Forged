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
      <legend className="text-sm font-medium">{legend}</legend>
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
        {options.map(([id, label]) => (
          <label key={id} className="flex items-center gap-1 text-sm">
            <input type="radio" name={name} value={id} checked={value === id} onChange={() => onChange(id)} />
            {label}
          </label>
        ))}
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

  const btn = "rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50";
  const btn2 = "rounded-md border px-3 py-2 text-sm font-medium hover:bg-neutral-100 disabled:opacity-50";
  const input = "w-full rounded-md border p-2 text-base";

  return (
    <div className="mt-8 flex flex-col gap-10">
      {(initialFormat === "carousel" || initialTopic !== "" || initialAngle !== "") && (
        <p role="status" className="rounded-md border border-neutral-200 bg-neutral-50 p-3 text-sm text-neutral-700">
          Prefilled from your selected carousel angle.
        </p>
      )}
      <div role="alert" aria-live="assertive">
        {error && <p className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      </div>

      <section aria-labelledby="sw">
        <h2 id="sw" className="text-lg font-semibold">
          1. Switches and look
        </h2>
        {loaded && !render && (
          <p className="mt-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            Rendering is off. Turn it on to make slide images.
          </p>
        )}
        <div className="mt-3 flex flex-col gap-3">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={render} onChange={(e) => setRender(e.target.checked)} />
            Carousel rendering on
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={icons} onChange={(e) => setIcons(e.target.checked)} />
            Icons on
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={logoOn} onChange={(e) => setLogoOn(e.target.checked)} />
            Logo on
          </label>
          <fieldset className="min-w-0">
            <legend className="text-sm font-medium">Theme</legend>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-2">
              {THEMES.map((t) => (
                <label key={t.id} className="flex items-center gap-2 text-sm">
                  <input type="radio" name="theme" value={t.id} checked={theme === t.id} onChange={() => setTheme(t.id)} />
                  <span aria-hidden="true" className="flex">
                    {t.swatch.map((c) => (
                      <span key={c} className="inline-block h-4 w-4 border" style={{ background: c }} />
                    ))}
                  </span>
                  {t.label}
                </label>
              ))}
            </div>
          </fieldset>
          <Radios legend="Corners" name="corner" options={CORNERS} value={corner} onChange={setCorner} />
          <Radios legend="Card style" name="card" options={CARDS} value={card} onChange={setCard} />
          <Radios legend="Padding" name="padding" options={PADDINGS} value={padding} onChange={setPadding} />
          <div>
            <button type="button" onClick={saveSwitches} disabled={busy !== "" || !loaded} className={btn}>
              {busy === "save" ? "Saving..." : "Save these choices"}
            </button>
          </div>
          <p role="status" className="text-sm text-green-800">
            {saveMsg}
          </p>
        </div>
      </section>

      <section aria-labelledby="dk">
        <h2 id="dk" className="text-lg font-semibold">
          2. Make the slides
        </h2>
        <form onSubmit={makeSlides} className="mt-3 flex flex-col gap-3">
          <label htmlFor="c-date" className="text-sm font-medium">
            Date
          </label>
          <input id="c-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={input} />
          <label htmlFor="c-topic" className="text-sm font-medium">
            Topic
          </label>
          <input id="c-topic" value={topic} maxLength={300} onChange={(e) => setTopic(e.target.value)} className={input} />
          <label htmlFor="c-angle" className="text-sm font-medium">
            Angle title
          </label>
          <input id="c-angle" value={angle} maxLength={300} onChange={(e) => setAngle(e.target.value)} className={input} />
          <Radios legend="Channel" name="channel" options={CHANNELS} value={channel} onChange={setChannel} />
          <fieldset className="min-w-0">
            <legend className="text-sm font-medium">Colour overrides (optional, like #1a2b3c)</legend>
            <div className="mt-1 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {COLOR_FIELDS.map(([k, label]) => {
                const invalid = colors[k] !== "" && !HEX.test(colors[k]);
                return (
                  <div key={k}>
                    <label htmlFor={`c-${k}`} className="text-sm">
                      {label}
                    </label>
                    <input
                      id={`c-${k}`}
                      value={colors[k]}
                      maxLength={7}
                      placeholder="#000000"
                      aria-invalid={invalid}
                      aria-describedby={invalid ? `c-${k}-err` : undefined}
                      onChange={(e) => setColors({ ...colors, [k]: e.target.value })}
                      className={input}
                    />
                    {invalid && (
                      <p id={`c-${k}-err`} className="text-xs text-red-800">
                        Use six characters after the #, like #1a2b3c.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </fieldset>
          <div>
            <button
              type="submit"
              className={btn}
              disabled={busy !== "" || topic.trim() === "" || angle.trim() === "" || badColors.length > 0}
            >
              {busy === "deck" ? "Making slides..." : "Make the slides"}
            </button>
          </div>
        </form>
        <p role="status" className="mt-2 text-sm text-neutral-700">
          {deckNote}
        </p>
        {slides.length > 0 && (
          <div className="mt-4">
            <p className="text-sm text-neutral-600">Saved on this computer: content/{deckPath}</p>
            <ol className="mt-2 flex flex-col gap-3">
              {slides.map((s, i) => (
                <li key={i} className="rounded-md border p-3">
                  <p className="text-xs uppercase text-neutral-500">
                    Slide {i + 1} ({s.type})
                  </p>
                  <p className="font-medium">{s.title}</p>
                  {s.body && <p className="whitespace-pre-line text-sm text-neutral-700">{s.body}</p>}
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>

      <section aria-labelledby="rd">
        <h2 id="rd" className="text-lg font-semibold">
          3. Render images
        </h2>
        <p className="mt-1 text-sm text-neutral-600">Uses the saved deck for the date and channel above.</p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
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
              className="rounded-md border px-2.5 py-2 text-sm"
            >
              <option value="zip">ZIP (PNGs + PDF + alt.txt)</option>
              <option value="json">JSON metadata</option>
            </select>
            <button
              type="button"
              onClick={exportDeckFiles}
              disabled={busy !== "" || !date}
              className={btn2}
            >
              {busy === "export" ? "Exporting..." : "Export Deck"}
            </button>
          </div>
        </div>
        <p role="status" className="mt-2 text-sm text-neutral-700">
          {renderNote}
        </p>
        {exportError && (
          <p role="alert" className="mt-1 rounded-md border border-red-300 bg-red-50 p-2.5 text-sm text-red-800">
            {exportError}
          </p>
        )}
        {exportNote && (
          <p role="status" className="mt-1 text-sm text-green-800">
            {exportNote}
          </p>
        )}
        {exportedDeck && (
          <div className="mt-3 rounded-md border bg-neutral-50 p-3 text-sm">
            <p className="font-medium text-neutral-900">Deck export summary</p>
            <ul className="mt-1 list-disc pl-5 text-neutral-700">
              {exportedDeck.deckPath && <li>Deck JSON: content/{exportedDeck.deckPath}</li>}
              <li>PNG slides: {exportedDeck.pngs.length}</li>
              <li>PDF: {exportedDeck.pdf ? `content/${exportedDeck.pdf}` : "None"}</li>
              <li>Alt text file: {exportedDeck.altPath ? `content/${exportedDeck.altPath}` : "Generated from slides"}</li>
            </ul>
            {exportedDeck.altText && (
              <pre className="mt-2 whitespace-pre-wrap break-words rounded border bg-white p-2 text-xs text-neutral-700">
                {exportedDeck.altText}
              </pre>
            )}
          </div>
        )}
        {files.length > 0 && (
          <div className="mt-3">
            <p className="text-sm text-neutral-600">
              The images are saved on this computer, in the folder shown below. The browser cannot open them from
              here, so open that folder in File Explorer.
            </p>
            <ul className="mt-2 list-disc break-all pl-5 text-sm">
              {files.map((f) => (
                <li key={f}>content/{f}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section aria-labelledby="ic">
        <h2 id="ic" className="text-lg font-semibold">
          4. Icon finder
        </h2>
        <p className="mt-1 text-sm text-neutral-600">Shows icon names only. Use the name in a slide.</p>
        <form onSubmit={searchIcons} className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label htmlFor="i-q" className="text-sm font-medium">
              Search icons
            </label>
            <input id="i-q" value={q} maxLength={60} onChange={(e) => setQ(e.target.value)} className={input} />
          </div>
          <button type="submit" className={btn2}>
            Search
          </button>
        </form>
        <p role="status" className="mt-2 text-sm text-neutral-700">
          {iconNote}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {names.map((n) => (
            <button key={n} type="button" className={btn2} onClick={() => setQ(n)}>
              {n}
            </button>
          ))}
        </div>
      </section>

      <section aria-labelledby="lg">
        <h2 id="lg" className="text-lg font-semibold">
          5. Logo
        </h2>
        <p className="mt-2 text-sm">
          {logo.present ? `A ${String(logo.kind).toUpperCase()} logo is in place.` : "No logo yet."}
        </p>
        <label htmlFor="l-file" className="mt-3 block text-sm font-medium">
          Choose a PNG or SVG file (up to 2 MB)
        </label>
        <input id="l-file" type="file" accept=".png,.svg" onChange={uploadLogo} disabled={busy !== ""} className="mt-1 text-sm" />
        <p className="mt-2 text-sm text-neutral-600">Uploading a new logo replaces the old one.</p>
        <p role="status" className="mt-2 text-sm text-neutral-800">
          {logoMsg}
        </p>
      </section>
    </div>
  );
}
