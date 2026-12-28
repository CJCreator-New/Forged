import type { Page } from "@playwright/test";

export const REQUIRED: Record<string, string[]> = {
  home: ["filled", "empty", "loading", "unavailable"],
  daily: ["empty", "loading", "angles", "drafts", "error"],
  week: ["empty", "loading", "schedule", "perf", "error"],
  carousel: ["empty", "loading", "deck", "error"],
  settings: ["filled", "loading", "error"],
  voice: ["empty", "filled", "loading", "error"],
};

export const FAILED_KINDS = ["error", "unavailable"];
export const LOADING_KIND = "loading";

export type Cell = { screen: string; kind: string; states: string[] };

export function covers(name: string, screen: string, kind: string): boolean {
  if (name === `${screen}-${kind}`) return true;
  return name.startsWith(`${screen}-`) && (name.startsWith(`${screen}-${kind}-`) || name.endsWith(`-${kind}`));
}

export function coverage(names: string[], required: Record<string, string[]> = REQUIRED): Cell[] {
  return Object.entries(required).flatMap(([screen, kinds]) => kinds.map((kind) => ({ screen, kind, states: names.filter((name) => covers(name, screen, kind)) })));
}

export function matrix(cells: Cell[]): string {
  const screens = Array.from(new Set(cells.map((c) => c.screen)));
  return screens
    .map((screen) => {
      const row = cells.filter((c) => c.screen === screen).map((c) => `${c.kind}=${c.states.length ? "present" : "MISSING"}`);
      return `${screen}: ${row.join(" ")}`;
    })
    .join("\n");
}

export type Junk = { token: string; selector: string; text: string };
export type Snapshot = {
  h1: number;
  mains: number;
  mainChars: number;
  junk: Junk[];
  alerts: string[];
  statuses: string[];
  busy: number;
  skeletons: number;
  recovery: string[];
};

function inspect(): Snapshot {
  const q = window.__q;
  const main = document.querySelector("main");
  const out: Snapshot = { h1: 0, mains: document.querySelectorAll("main").length, mainChars: 0, junk: [], alerts: [], statuses: [], busy: 0, skeletons: 0, recovery: [] };
  out.h1 = Array.from(document.querySelectorAll('h1, [role="heading"][aria-level="1"]')).filter((el) => !el.closest("nextjs-portal") && el.checkVisibility()).length;
  if (!main) return out;
  out.mainChars = q.clean((main as HTMLElement).innerText).length;
  const patterns: [string, RegExp][] = [
    ["undefined", /\bundefined\b/],
    ["NaN", /\bNaN\b/],
    ["[object Object]", /\[object Object\]/],
    ["null", /\bnull\b/],
    ["unmocked", /unmocked/i],
  ];
  const scan = (text: string | null | undefined, node: Node) => {
    if (!text) return;
    for (const [token, pattern] of patterns) if (pattern.test(text)) out.junk.push({ token, selector: q.sel(node), text: q.clean(text).slice(0, 60) });
  };
  const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentElement?.closest("script, style")) continue;
    scan(node.nodeValue, node);
  }
  for (const el of Array.from(main.querySelectorAll("*"))) {
    for (const attr of ["aria-label", "title", "placeholder", "alt"]) scan(el.getAttribute(attr), el);
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) scan(el.value, el);
  }
  const worded = (el: Element) => (/[A-Za-z]{2,}/.test(q.clean(el.textContent)) ? q.clean(el.textContent) : "");
  out.alerts = Array.from(main.querySelectorAll('[role="alert"]'))
    .filter((el) => q.shown(el))
    .map(worded)
    .filter(Boolean);
  const failureShown = Array.from(main.querySelectorAll("p, span, li, h2, h3")).some((el) => el.children.length === 0 && /^unavailable$|^could not /i.test(q.clean(el.textContent)) && q.shown(el) && !q.veiled(el));
  out.statuses = Array.from(main.querySelectorAll('[role="status"], [aria-live="polite"]'))
    .filter((el) => failureShown || (q.shown(el) && !q.veiled(el)))
    .map((el) => worded(el) || q.clean(el.getAttribute("aria-label")))
    .filter(Boolean);
  out.busy = Array.from(main.querySelectorAll('[aria-busy="true"]')).filter((el) => q.shown(el)).length;
  out.skeletons = Array.from(main.querySelectorAll("*")).filter((el) => (el.classList.contains("skeleton") || getComputedStyle(el).animationName === "shimmer") && q.shown(el)).length;
  out.recovery = Array.from(main.querySelectorAll('button, a[href], [role="button"]'))
    .filter((el) => q.shown(el) && !q.veiled(el) && !(el as HTMLButtonElement).disabled && el.getAttribute("aria-disabled") !== "true")
    .map((el) => q.clean(el.getAttribute("aria-label")) || q.clean(el.textContent))
    .filter(Boolean);
  return out;
}

export async function inspectState(page: Page): Promise<Snapshot> {
  return page.evaluate(inspect);
}

export function stateFailures(kinds: string[], snap: Snapshot): string[] {
  const out: string[] = [];
  if (snap.h1 !== 1) out.push(`expected exactly one h1, found ${snap.h1}`);
  if (snap.mains !== 1) out.push(`expected exactly one <main>, found ${snap.mains}`);
  if (snap.mainChars === 0) out.push(`<main> shows no text`);
  for (const junk of snap.junk) out.push(`"${junk.token}" rendered in ${junk.selector} ("${junk.text}")`);
  if (kinds.some((k) => FAILED_KINDS.includes(k))) {
    if (snap.alerts.length === 0 && snap.statuses.length === 0) out.push(`no role="alert" or status text with words inside <main>`);
    if (snap.recovery.length === 0) out.push(`no enabled button or link inside <main> to recover with`);
  }
  if (kinds.includes(LOADING_KIND)) {
    if (snap.statuses.length === 0 && snap.busy === 0 && snap.skeletons === 0) out.push(`no role="status", aria-busy or skeleton inside <main>`);
    if (snap.alerts.length > 0) out.push(`a loading state shows an error: "${snap.alerts[0].slice(0, 80)}"`);
  }
  return out;
}
