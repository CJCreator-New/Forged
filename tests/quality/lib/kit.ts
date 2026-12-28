import type { Page } from "@playwright/test";

export type Rgba = [number, number, number, number];

export type Kit = {
  sel: (node: Node | null | undefined) => string;
  clean: (text: string | null | undefined) => string;
  paint: (layers: string[]) => Rgba;
  contrast: (a: Rgba, b: Rgba) => number;
  shown: (el: Element) => boolean;
  veiled: (el: Element) => boolean;
  backdrop: (el: Element | null) => string[];
  fullText: (el: Element) => boolean;
  control: (el: Element) => Element | null;
  viewport: () => { width: number; height: number };
  pulse: () => Pulse;
};

export type Pulse = { stamp: string; raw: number; waits: string[] };

declare global {
  interface Window {
    __q: Kit;
    __qHeld?: string[];
  }
}

export function installKit(): void {
  const ANCHORS = new Set(["MAIN", "NAV", "ASIDE", "HEADER", "FOOTER", "DIALOG", "FORM", "SECTION", "TABLE"]);
  const CONTROL =
    'a[href], button, summary, label, [role="button"], [role="link"], [role="tab"], [role="option"], [role="menuitem"], [role="switch"], [role="checkbox"], [role="radio"]';
  let ctx: CanvasRenderingContext2D | null = null;

  function clean(text: string | null | undefined): string {
    return (text ?? "").replace(/\s+/g, " ").trim();
  }

  function segment(el: Element): string {
    const tag = el.tagName.toLowerCase();
    if (el.id) return `${tag}#${el.id}`;
    const role = el.getAttribute("role");
    const label = el.getAttribute("aria-label");
    let out = role ? `${tag}[role=${role}]` : tag;
    if (label) return `${out}[aria-label="${label.slice(0, 40)}"]`;
    const parent = el.parentElement;
    if (parent) {
      const same = Array.from(parent.children).filter((c) => c.tagName === el.tagName);
      if (same.length > 1) out += `:nth-of-type(${same.indexOf(el) + 1})`;
    }
    return out;
  }

  function sel(node: Node | null | undefined): string {
    if (!node) return "(removed node)";
    const el = node.nodeType === 1 ? (node as Element) : node.parentElement;
    if (!el) return "(detached node)";
    if (el === document.documentElement) return "html";
    if (el === document.body) return "body";
    const parts: string[] = [];
    let cur: Element | null = el;
    let anchored = false;
    while (cur && cur !== document.body && cur !== document.documentElement && parts.length < 3) {
      parts.unshift(segment(cur));
      if (cur.id || cur.tagName === "MAIN") {
        anchored = true;
        break;
      }
      cur = cur.parentElement;
    }
    let out = parts.join(" > ");
    if (!anchored && cur && cur !== document.body && cur !== document.documentElement) {
      let anchor: Element | null = cur;
      while (anchor && anchor !== document.body && !(anchor.id || anchor.getAttribute("aria-label") || ANCHORS.has(anchor.tagName))) anchor = anchor.parentElement;
      if (anchor && anchor !== document.body && anchor !== document.documentElement) out = `${segment(anchor)} ${anchor === cur ? ">" : "…"} ${out}`;
    }
    const field = el as HTMLInputElement;
    const hint = el.getAttribute("aria-label") ? "" : clean(el.textContent) || clean(field.placeholder) || clean(el.getAttribute("name"));
    if (hint) out += ` "${hint.slice(0, 28)}${hint.length > 28 ? "…" : ""}"`;
    if (!el.isConnected) out += " (detached)";
    return out;
  }

  function paint(layers: string[]): Rgba {
    if (!ctx) {
      const canvas = document.createElement("canvas");
      canvas.width = 1;
      canvas.height = 1;
      ctx = canvas.getContext("2d", { willReadFrequently: true });
    }
    if (!ctx) return [0, 0, 0, 0];
    ctx.clearRect(0, 0, 1, 1);
    for (const layer of layers) {
      ctx.fillStyle = "rgba(0, 0, 0, 0)";
      ctx.fillStyle = layer;
      ctx.fillRect(0, 0, 1, 1);
    }
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2], Math.round((d[3] / 255) * 1000) / 1000];
  }

  function luminance(c: Rgba): number {
    const lin = (v: number) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  }

  function contrast(a: Rgba, b: Rgba): number {
    const la = luminance(a);
    const lb = luminance(b);
    const ratio = (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
    return Math.round(ratio * 100) / 100;
  }

  function shown(el: Element): boolean {
    if (!el.isConnected) return false;
    if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  function veiled(el: Element): boolean {
    for (let cur: Element | null = el; cur && cur !== document.body; cur = cur.parentElement) {
      const s = getComputedStyle(cur);
      const r = cur.getBoundingClientRect();
      const clipped = s.overflowX !== "visible" || s.clipPath !== "none" || s.clip !== "auto";
      if (r.width <= 1 && r.height <= 1 && clipped) return true;
      if (s.opacity === "0") return true;
    }
    return false;
  }

  function backdrop(el: Element | null): string[] {
    const layers: string[] = [];
    for (let cur = el; cur; cur = cur.parentElement) {
      const color = getComputedStyle(cur).backgroundColor;
      const alpha = paint([color])[3];
      if (alpha <= 0) continue;
      layers.unshift(color);
      if (alpha >= 0.999) return layers;
    }
    return [matchMedia("(prefers-color-scheme: dark)").matches ? "#121212" : "#ffffff", ...layers];
  }

  function control(el: Element): Element | null {
    return el.closest(CONTROL);
  }

  function fullText(el: Element): boolean {
    const text = clean(el.textContent).toLowerCase();
    if (!text) return true;
    let depth = 0;
    for (let cur: Element | null = el; cur && cur !== document.body && depth < 6; cur = cur.parentElement, depth++) {
      const title = clean(cur.getAttribute("title")).toLowerCase();
      if (title.includes(text)) return true;
      const label = clean(cur.getAttribute("aria-label")).toLowerCase();
      if (label.includes(text)) return true;
      const by = (cur.getAttribute("aria-labelledby") ?? "").split(/\s+/).filter(Boolean);
      const named = clean(by.map((id) => document.getElementById(id)?.textContent ?? "").join(" ")).toLowerCase();
      if (named.includes(text)) return true;
      if (cur.matches(CONTROL)) return !label && by.length === 0;
    }
    return false;
  }

  function viewport() {
    return { width: document.documentElement.clientWidth, height: document.documentElement.clientHeight };
  }

  const held = new Set(window.__qHeld ?? []);
  const HYDRATED = "main button, main a[href], main input, main select, main textarea";
  let beats = 0;
  let started = 0;
  let open = 0;
  new MutationObserver((records) => {
    beats += records.length;
  }).observe(document, { childList: true, subtree: true, attributes: true, characterData: true });

  const native = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : null;
    const url = new URL(request ? request.url : String(input), window.location.href);
    const method = (init?.method ?? request?.method ?? "GET").toUpperCase();
    if (!url.pathname.startsWith("/api/") || held.has(`${method} ${url.pathname}`)) return native(input, init);
    started++;
    open++;
    const done = () => {
      setTimeout(() => {
        open--;
      }, 0);
    };
    try {
      const response = await native(input, init);
      response.clone().arrayBuffer().then(done, done);
      return response;
    } catch (error) {
      done();
      throw error;
    }
  };

  function pulse(): Pulse {
    const waits: string[] = [];
    if (document.readyState !== "complete") waits.push("document");
    if (document.fonts.status !== "loaded") waits.push("fonts");
    if (open > 0) waits.push(`${open} api`);
    const raw = Array.from(document.querySelectorAll(HYDRATED)).filter((el) => !Object.keys(el).some((key) => key.startsWith("__react"))).length;
    return { stamp: `${beats} ${started}`, raw, waits };
  }

  window.__q = { sel, clean, paint, contrast, shown, veiled, backdrop, fullText, control, viewport, pulse };
}

export async function addKit(page: Page, held: string[] = []): Promise<void> {
  await page.addInitScript((keys) => {
    window.__qHeld = keys;
  }, held);
  await page.addInitScript(installKit);
}
