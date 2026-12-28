import type { Page } from "@playwright/test";
import { calm } from "./load";

export type Wide = { selector: string; width: number };
export type Overflow = { scrollWidth: number; clientWidth: number; excess: number; wide: Wide[]; culprits: string[]; cut: string[] };
export type Pinned = { selector: string; position: string; height: number };
export type Chrome = { pinned: Pinned[]; sticky: number; bars: { name: string; position: string }[] };
export type Clip = { selector: string; axis: "block" | "inline"; by: number; truncation: boolean };

export const ZOOM_VIEWPORTS = [
  { label: "200%", width: 640, height: 512 },
  { label: "400%", width: 320, height: 256 },
] as const;
export const TEXT_ZOOM_WIDTHS = [360, 1280] as const;
export const STRETCH = 0.4;

function measureOverflow(): Overflow {
  const q = window.__q;
  const doc = document.documentElement;
  const limit = doc.clientWidth;
  const scroller = (el: Element) => {
    const s = getComputedStyle(el);
    return (s.overflowX === "auto" || s.overflowX === "scroll") && (el.hasAttribute("tabindex") || el.getAttribute("role") === "region");
  };
  const wide: Wide[] = [];
  const visit = (el: Element, parentWide: boolean) => {
    if (!el.checkVisibility()) return;
    const width = el.getBoundingClientRect().width;
    const isWide = width > limit + 1;
    if (isWide && !parentWide && !q.veiled(el)) wide.push({ selector: q.sel(el), width: Math.round(width) });
    if (scroller(el)) return;
    for (const child of Array.from(el.children)) visit(child, isWide);
  };
  const main = document.querySelector("main");
  if (main) for (const child of Array.from(main.children)) visit(child, false);
  const culprits: string[] = [];
  const ghosts: string[] = [];
  const cut: string[] = [];
  const spill = (el: Element) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.right > limit + 1;
  };
  const hunt = (el: Element, pinned: boolean) => {
    if (!el.checkVisibility() || el.matches("dialog, [popover]")) return;
    const s = getComputedStyle(el);
    const fixed = pinned || s.position === "fixed";
    const contained = s.overflowX !== "visible";
    const kids = contained ? [] : Array.from(el.children).filter(spill);
    if (spill(el) && kids.length === 0 && !q.veiled(el)) {
      const past = Math.round(el.getBoundingClientRect().right - limit);
      if (fixed) cut.push(`${q.sel(el)} is fixed and ends ${past}px past the viewport edge, where it cannot be scrolled to`);
      else culprits.push(`${q.sel(el)} ends ${past}px past the viewport`);
    }
    if (contained) return;
    for (const child of Array.from(el.children)) hunt(child, fixed);
  };
  for (const child of Array.from(document.body.children)) hunt(child, false);
  if (doc.scrollWidth <= limit) culprits.length = 0;
  else {
    const probe = document.createElement("style");
    probe.textContent = "[data-q-probe]::before, [data-q-probe]::after { display: none !important; }";
    document.head.append(probe);
    const generated = (el: Element, pseudo: string) => {
      const s = getComputedStyle(el, pseudo);
      return s.content !== "none" && s.content !== "normal" && (s.position === "absolute" || s.position === "fixed");
    };
    for (const el of Array.from(document.body.querySelectorAll("*"))) {
      if (ghosts.length >= 3 || doc.scrollWidth <= limit) break;
      if (!el.checkVisibility() || !(generated(el, "::before") || generated(el, "::after"))) continue;
      const before = doc.scrollWidth;
      el.setAttribute("data-q-probe", "");
      const after = doc.scrollWidth;
      if (after < before) ghosts.push(`${q.sel(el)} has a generated ::before or ::after box that ends ${before - limit}px past the viewport`);
      else el.removeAttribute("data-q-probe");
    }
    document.querySelectorAll("[data-q-probe]").forEach((el) => el.removeAttribute("data-q-probe"));
    probe.remove();
  }
  return { scrollWidth: doc.scrollWidth, clientWidth: limit, excess: Math.max(0, doc.scrollWidth - limit), wide: wide.slice(0, 8), culprits: [...culprits.slice(0, 4), ...ghosts], cut: cut.slice(0, 4) };
}

function measureChrome(): Chrome {
  const q = window.__q;
  const pinned: Pinned[] = [];
  let sticky = 0;
  for (const el of Array.from(document.body.querySelectorAll("*"))) {
    const position = getComputedStyle(el).position;
    if (position !== "fixed" && position !== "sticky") continue;
    if (el.closest("dialog, [popover]") || !q.shown(el) || q.veiled(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.height < 8 || r.width < 8) continue;
    if (position === "sticky") sticky++;
    else if (!el.matches('[role="status"][aria-label="Notifications"]')) pinned.push({ selector: q.sel(el), position, height: Math.round(r.height) });
  }
  const bars: { name: string; position: string }[] = [];
  const tabs = document.querySelector('nav[aria-label="Main navigation"]');
  if (tabs) bars.push({ name: "tab bar", position: getComputedStyle(tabs).position });
  const home = tabs?.parentElement?.querySelector(':scope > div a[href="/"]');
  const top = home ? Array.from(tabs?.parentElement?.children ?? []).find((child) => child.contains(home)) : null;
  if (top) bars.push({ name: "top bar", position: getComputedStyle(top).position });
  return { pinned, sticky, bars };
}

function measureClips(): Clip[] {
  const q = window.__q;
  const out: Clip[] = [];
  const range = document.createRange();
  const clips = (value: string) => value === "hidden" || value === "clip";
  for (const el of Array.from(document.body.querySelectorAll("*"))) {
    const s = getComputedStyle(el);
    const blockClip = clips(s.overflowY) && el.scrollHeight > el.clientHeight + 1;
    const inlineClip = clips(s.overflowX) && el.scrollWidth > el.clientWidth + 1;
    if (!blockClip && !inlineClip) continue;
    if (!q.clean(el.textContent) || !q.shown(el) || q.veiled(el)) continue;
    if (el.closest('.skeleton, [aria-hidden="true"], svg, nextjs-portal')) continue;
    const box = el.getBoundingClientRect();
    const left = box.left + el.clientLeft;
    const top = box.top + el.clientTop;
    const right = left + el.clientWidth;
    const bottom = top + el.clientHeight;
    let block = 0;
    let inline = 0;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (node.nodeType === 3) return NodeFilter.FILTER_ACCEPT;
        const child = node as Element;
        const cs = getComputedStyle(child);
        if (cs.display === "none" || cs.visibility === "hidden" || cs.overflowX !== "visible" || cs.overflowY !== "visible") return NodeFilter.FILTER_REJECT;
        if (child.getAttribute("aria-hidden") === "true") return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_SKIP;
      },
    });
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!q.clean(node.nodeValue)) continue;
      const slack = parseFloat(getComputedStyle(node.parentElement ?? el).fontSize) * 0.25;
      range.selectNodeContents(node);
      for (const r of Array.from(range.getClientRects())) {
        if (r.width === 0 || r.height === 0) continue;
        if (blockClip) block = Math.max(block, r.bottom - bottom - slack, top - r.top - slack);
        if (inlineClip) inline = Math.max(inline, r.right - right - 2, left - r.left - 2);
      }
    }
    if (block <= 0 && inline <= 0) continue;
    const truncation = s.textOverflow === "ellipsis" || s.webkitLineClamp !== "none";
    if (truncation && q.fullText(el)) continue;
    out.push({ selector: q.sel(el), axis: block > 0 ? "block" : "inline", by: Math.round(Math.max(block, inline)), truncation });
  }
  return out.slice(0, 20);
}

function stretchLabels(ratio: number): number {
  const q = window.__q;
  const main = document.querySelector("main");
  if (!main) return 0;
  const targets = new Set<Element>(Array.from(main.querySelectorAll('button, [role="button"], summary, [role="tab"], label, legend, h1, h2, h3, h4, h5, h6, [role="heading"]')));
  for (const el of Array.from(main.querySelectorAll("span, div, strong, em, p, a"))) {
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const own = Array.from(el.childNodes).some((n) => n.nodeType === 3 && q.clean(n.nodeValue));
    if (own && s.whiteSpace === "nowrap" && r.height >= 12 && r.height <= 36 && parseFloat(s.borderTopLeftRadius) >= r.height / 2 - 1) targets.add(el);
  }
  const stretch = (text: string) => {
    const extra = Math.ceil(text.replace(/\s/g, "").length * ratio);
    const vowels = Array.from(text.matchAll(/[aeiou]/gi)).map((m) => m.index ?? 0);
    if (vowels.length === 0) return `${text.trimEnd()}${"~".repeat(extra)}${text.endsWith(" ") ? " " : ""}`;
    const each = Math.floor(extra / vowels.length);
    const rest = extra % vowels.length;
    let out = "";
    let seen = 0;
    for (let i = 0; i < text.length; i++) {
      out += text[i];
      if (vowels.includes(i)) {
        out += text[i].repeat(each + (seen < rest ? 1 : 0));
        seen++;
      }
    }
    return out;
  };
  const done = new Set<Node>();
  for (const target of Array.from(targets)) {
    if (q.veiled(target)) continue;
    const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (done.has(node) || !q.clean(node.nodeValue)) continue;
      if (node.parentElement?.closest('svg, [aria-hidden="true"]')) continue;
      node.nodeValue = stretch(node.nodeValue ?? "");
      done.add(node);
    }
  }
  return done.size;
}

export async function overflow(page: Page): Promise<Overflow> {
  return page.evaluate(measureOverflow);
}

export async function chrome(page: Page): Promise<Chrome> {
  return page.evaluate(measureChrome);
}

export async function clips(page: Page): Promise<Clip[]> {
  return page.evaluate(measureClips);
}

export async function stretch(page: Page, ratio = STRETCH): Promise<number> {
  const count = await page.evaluate(stretchLabels, ratio);
  await calm(page);
  return count;
}

export async function textZoom(page: Page, percent: number | null): Promise<void> {
  await page.evaluate((value) => {
    document.getElementById("__q-zoom")?.remove();
    if (value === null) return;
    const style = document.createElement("style");
    style.id = "__q-zoom";
    style.textContent = `html { font-size: ${value}% !important; }`;
    document.head.append(style);
  }, percent);
  await calm(page);
}

export function overflowFailures(label: string, o: Overflow): string[] {
  const out: string[] = [];
  if (o.excess > 0) out.push(`${label}: page scrolls sideways by ${o.excess}px (scrollWidth ${o.scrollWidth} > ${o.clientWidth})`, ...o.culprits.map((c) => `${label}: ${c}`));
  for (const w of o.wide) out.push(`${label}: ${w.selector} is ${w.width}px wide in a ${o.clientWidth}px viewport`);
  for (const c of o.cut) out.push(`${label}: ${c}`);
  return out;
}
