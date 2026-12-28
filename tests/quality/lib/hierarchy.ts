import type { Page } from "@playwright/test";

export type Heading = { level: number; text: string };
export type Primary = { selector: string; inView: boolean };
export type Hierarchy = {
  h1: number;
  h1Size: number;
  h1Text: string;
  largest: { size: number; selector: string } | null;
  headings: Heading[];
  primaries: Primary[];
  accent: string;
};

function measure(): Hierarchy {
  const q = window.__q;
  const main = document.querySelector("main");
  const h1s = Array.from(document.querySelectorAll('h1, [role="heading"][aria-level="1"]')).filter((el) => !el.closest("nextjs-portal") && el.checkVisibility());
  const h1 = h1s[0] ?? null;
  const h1Size = h1 ? parseFloat(getComputedStyle(h1).fontSize) : 0;
  let largest: { size: number; selector: string } | null = null;
  if (main) {
    for (const el of Array.from(main.querySelectorAll("*"))) {
      if (h1 && (el === h1 || h1.contains(el))) continue;
      if (!Array.from(el.childNodes).some((n) => n.nodeType === 3 && q.clean(n.nodeValue))) continue;
      if (el.closest('svg, [role="img"], [aria-hidden="true"]') || !q.shown(el) || q.veiled(el)) continue;
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (!largest || size > largest.size) largest = { size, selector: q.sel(el) };
    }
  }
  const headings: Heading[] = [];
  if (main) {
    for (const el of Array.from(main.querySelectorAll('h1, h2, h3, h4, h5, h6, [role="heading"]'))) {
      if (!el.checkVisibility()) continue;
      const level = Number(el.getAttribute("aria-level")) || Number(el.tagName.slice(1)) || 2;
      headings.push({ level, text: q.clean(el.textContent).slice(0, 40) });
    }
  }
  const probe = document.createElement("span");
  probe.style.cssText = "position:absolute;width:0;height:0;background-color:var(--color-accent)";
  document.body.append(probe);
  const accentCss = getComputedStyle(probe).backgroundColor;
  probe.remove();
  const accent = q.paint([accentCss]);
  const view = q.viewport();
  const primaries: Primary[] = [];
  const selection = '[role="switch"], [role="tab"], [role="radio"], [role="checkbox"], [role="option"], [aria-pressed], [aria-checked], [aria-selected]';
  for (const el of Array.from(document.querySelectorAll('button, a[href], [role="button"], [role="link"], input[type="submit"], input[type="button"]'))) {
    if (el.matches(selection) || el.closest("nextjs-portal") || !q.shown(el) || q.veiled(el)) continue;
    const bg = q.paint([getComputedStyle(el).backgroundColor]);
    if (bg[3] < 0.9 || accent[3] === 0) continue;
    if (Math.abs(bg[0] - accent[0]) > 2 || Math.abs(bg[1] - accent[1]) > 2 || Math.abs(bg[2] - accent[2]) > 2) continue;
    const r = el.getBoundingClientRect();
    const cx = (r.left + r.right) / 2;
    const cy = (r.top + r.bottom) / 2;
    primaries.push({ selector: q.sel(el), inView: cx >= 0 && cx <= view.width && cy >= 0 && cy <= view.height });
  }
  return { h1: h1s.length, h1Size, h1Text: h1 ? q.clean(h1.textContent).slice(0, 40) : "", largest, headings, primaries, accent: `rgb(${accent.slice(0, 3).join(" ")})` };
}

export async function measureHierarchy(page: Page): Promise<Hierarchy> {
  await page.evaluate(() => window.scrollTo(0, 0));
  return page.evaluate(measure);
}

export function hierarchyFailures(h: Hierarchy): string[] {
  const out: string[] = [];
  if (h.h1 !== 1) out.push(`expected exactly one h1, found ${h.h1}`);
  if (h.h1 >= 1 && h.largest && h.largest.size >= h.h1Size) out.push(`h1 "${h.h1Text}" is ${h.h1Size}px but ${h.largest.selector} is ${h.largest.size}px`);
  const inView = h.primaries.filter((p) => p.inView);
  if (inView.length > 1) out.push(`${inView.length} primary actions in the first viewport: ${inView.map((p) => p.selector).join(" | ")}`);
  let previous = 0;
  for (const heading of h.headings) {
    if (previous > 0 && heading.level > previous + 1) out.push(`heading level jumps from h${previous} to h${heading.level} at "${heading.text}"`);
    previous = heading.level;
  }
  return out;
}

export async function squint(page: Page, file: string): Promise<void> {
  await page.evaluate(() => {
    const style = document.createElement("style");
    style.id = "__q-squint";
    style.textContent = "body { filter: blur(6px) !important; }";
    document.head.append(style);
  });
  await page.screenshot({ path: file, fullPage: true, animations: "disabled" });
  await page.evaluate(() => document.getElementById("__q-squint")?.remove());
}
