import type { Page } from "@playwright/test";

export type FocusMode = "light" | "dark" | "forced";
export type FocusFailure = { kind: "no-indicator" | "low-contrast" | "obscured" | "offscreen" | "focus-lost" | "no-skip-link" | "no-stops"; where: string; detail: string };
export type FocusWalk = { stops: number; internal: number; capped: boolean; failures: FocusFailure[]; minRatio: number | null };

type Stop = {
  body: boolean;
  first: boolean;
  skip: boolean;
  internal: boolean;
  selector: string;
  host: string;
  visible: boolean;
  outline: string;
  shadow: boolean;
  ratio: number;
  ring: string;
  ground: string;
  inside: boolean;
  box: string;
  hitOk: boolean;
  hit: string;
};

declare global {
  interface Window {
    __focusStart: Element | null;
  }
}

export const MAX_STOPS = 250;
export const MIN_RATIO = 3;
export const MIN_WIDTH = 2;

const CALM = "*, *::before, *::after { transition: none !important; animation: none !important; scroll-behavior: auto !important; }";

function armFocus(css: string): boolean {
  const modal = document.querySelector("dialog:modal");
  document.getElementById("__q-start")?.remove();
  document.getElementById("__q-calm")?.remove();
  const style = document.createElement("style");
  style.id = "__q-calm";
  style.textContent = css;
  document.head.append(style);
  const start = document.createElement("span");
  start.id = "__q-start";
  start.tabIndex = -1;
  start.style.cssText = "position:fixed;top:0;left:0;width:0;height:0;outline:none";
  (modal ?? document.body).prepend(start);
  window.scrollTo(0, 0);
  start.focus({ preventScroll: true });
  window.__focusStart = null;
  return modal !== null;
}

function disarmFocus(): void {
  document.getElementById("__q-start")?.remove();
  document.getElementById("__q-calm")?.remove();
  (document.activeElement as HTMLElement | null)?.blur?.();
  window.scrollTo(0, 0);
}

function inspectStop(arg: { index: number; minWidth: number }): Stop {
  const q = window.__q;
  const el = document.activeElement;
  const blank: Stop = {
    body: true,
    first: false,
    skip: false,
    internal: false,
    selector: "body",
    host: "",
    visible: false,
    outline: "",
    shadow: false,
    ratio: 0,
    ring: "",
    ground: "",
    inside: false,
    box: "",
    hitOk: false,
    hit: "",
  };
  if (!el || el === document.body || el === document.documentElement || el.id === "__q-start") return blank;
  if (arg.index === 0) window.__focusStart = el;
  const first = arg.index > 0 && el === window.__focusStart;
  const href = el.getAttribute("href") ?? "";
  const target = href.startsWith("#") && href.length > 1 ? document.getElementById(href.slice(1)) : null;
  const skip = el.tagName === "A" && !!target && (target.tagName === "MAIN" || !!target.closest("main") || !!target.querySelector("main"));

  const tiny = q.veiled(el);
  const labels: Element[] = [];
  const wrap = el.closest("label");
  if (wrap) labels.push(wrap);
  for (const label of Array.from((el as HTMLInputElement).labels ?? [])) if (!labels.includes(label)) labels.push(label);
  const wrappers: Element[] = [];
  if (tiny) for (let cur = el.parentElement, depth = 0; cur && cur !== document.body && depth < 2; cur = cur.parentElement, depth++) if (!labels.includes(cur)) wrappers.push(cur);
  const outlineOf = (node: Element) => {
    const s = getComputedStyle(node);
    const width = parseFloat(s.outlineWidth) || 0;
    return { ok: s.outlineStyle !== "none" && (s.outlineStyle === "auto" || width >= arg.minWidth), style: s.outlineStyle, width, offset: parseFloat(s.outlineOffset) || 0, color: s.outlineColor };
  };
  const candidates = tiny ? [...labels, ...wrappers] : [el, ...labels];
  const host = candidates.find((c) => outlineOf(c).ok) ?? candidates[0] ?? el;
  const outline = outlineOf(host);
  const layers = q.backdrop(outline.offset < 0 ? host : host.parentElement);
  const ground = q.paint(layers);
  const ring = q.paint([...layers, outline.color]);

  const box = tiny ? host : el;
  const rects = Array.from(box.getClientRects()).sort((a, b) => b.width * b.height - a.width * a.height);
  const rect = rects[0] ?? box.getBoundingClientRect();
  const view = q.viewport();
  const root = getComputedStyle(document.documentElement);
  const padding = (parseFloat(root.scrollPaddingTop) || 0) + (parseFloat(root.scrollPaddingBottom) || 0);
  const fits = el.tagName !== "TEXTAREA" && rect.width <= view.width && rect.height <= view.height - padding;
  const seen = { left: Math.max(rect.left, 0), top: Math.max(rect.top, 0), right: Math.min(rect.right, view.width), bottom: Math.min(rect.bottom, view.height) };
  const overlaps = seen.right - seen.left > 1 && seen.bottom - seen.top > 1;
  const inside = fits ? rect.left >= -1 && rect.top >= -1 && rect.right <= view.width + 1 && rect.bottom <= view.height + 1 : overlaps;
  let hitOk = true;
  let hit = "";
  if (overlaps && getComputedStyle(box).pointerEvents !== "none") {
    const top = document.elementFromPoint((seen.left + seen.right) / 2, (seen.top + seen.bottom) / 2);
    hitOk = !!top && (box.contains(top) || el.contains(top) || labels.some((l) => l.contains(top)));
    if (!hitOk) {
      let cover: Element | null = top;
      while (cover && !["fixed", "sticky"].includes(getComputedStyle(cover).position)) cover = cover.parentElement;
      hit = cover ? `${q.sel(cover)} (${getComputedStyle(cover).position})` : q.sel(top);
    }
  }
  return {
    body: false,
    first,
    skip,
    internal: !el.matches(":focus"),
    selector: q.sel(el),
    host: host === el ? "" : q.sel(host),
    visible: outline.ok,
    outline: `${outline.style} ${outline.width}px`,
    shadow: getComputedStyle(host).boxShadow !== "none",
    ratio: q.contrast(ring, ground),
    ring: `rgb(${ring.slice(0, 3).join(" ")})`,
    ground: `rgb(${ground.slice(0, 3).join(" ")})`,
    inside,
    box: `${Math.round(rect.left)},${Math.round(rect.top)} ${Math.round(rect.width)}x${Math.round(rect.height)} in ${view.width}x${view.height}`,
    hitOk,
    hit,
  };
}

export async function walkFocus(page: Page, mode: FocusMode, limit = MAX_STOPS): Promise<FocusWalk> {
  const failures: FocusFailure[] = [];
  let stops = 0;
  let internal = 0;
  let capped = true;
  let minRatio: number | null = null;
  let previous = "the start of the page";
  let lost = false;
  const modal = await page.evaluate(armFocus, CALM);
  for (let presses = 0; presses < limit + 2 && stops < limit; presses++) {
    await page.keyboard.press("Tab");
    await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    const stop = await page.evaluate(inspectStop, { index: stops, minWidth: MIN_WIDTH });
    if (stop.body) {
      if (stops === 0 || lost) {
        failures.push({ kind: stops === 0 ? "no-stops" : "focus-lost", where: "body", detail: stops === 0 ? "the first Tab press left focus on <body>" : `focus stayed on <body> after ${previous}` });
        capped = false;
        break;
      }
      lost = true;
      continue;
    }
    if (stop.first) {
      capped = false;
      break;
    }
    if (lost) failures.push({ kind: "focus-lost", where: previous, detail: "the next Tab press dropped focus to <body> before the end of the page" });
    lost = false;
    if (stops === 0 && !stop.skip && !modal) failures.push({ kind: "no-skip-link", where: stop.selector, detail: "first stop is not a skip link to <main>" });
    stops++;
    previous = stop.selector;
    const where = stop.host ? `${stop.selector} (indicator on ${stop.host})` : stop.selector;
    if (!stop.visible && stop.internal) {
      internal++;
    } else if (!stop.visible) {
      failures.push({ kind: "no-indicator", where, detail: `outline ${stop.outline}${stop.shadow ? ", box-shadow only" : ""}` });
    } else if (mode !== "forced") {
      minRatio = minRatio === null ? stop.ratio : Math.min(minRatio, stop.ratio);
      if (stop.ratio < MIN_RATIO) failures.push({ kind: "low-contrast", where, detail: `ring ${stop.ring} on ${stop.ground} is ${stop.ratio}:1` });
    }
    if (!stop.inside) failures.push({ kind: "offscreen", where, detail: `box ${stop.box}` });
    else if (!stop.hitOk) failures.push({ kind: "obscured", where, detail: `centre covered by ${stop.hit}` });
  }
  await page.evaluate(disarmFocus);
  return { stops, internal, capped, failures, minRatio };
}

export function mergeFailures(walks: { mode: FocusMode; walk: FocusWalk }[]): { kind: FocusFailure["kind"]; text: string }[] {
  const merged = new Map<string, { kind: FocusFailure["kind"]; where: string; detail: string; modes: FocusMode[] }>();
  for (const { mode, walk } of walks) {
    for (const failure of walk.failures) {
      const key = `${failure.kind} ${failure.where}`;
      const seen = merged.get(key);
      if (seen) {
        if (!seen.modes.includes(mode)) seen.modes.push(mode);
      } else merged.set(key, { ...failure, modes: [mode] });
    }
  }
  return Array.from(merged.values()).map((f) => ({ kind: f.kind, text: `${f.kind} [${f.modes.join(",")}] ${f.where}: ${f.detail}` }));
}
