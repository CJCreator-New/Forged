import type { Page } from "@playwright/test";

export type Truncated = { selector: string; text: string; visible: number; length: number; exposed: boolean };
export type FrontDom = { alerts: string[]; truncated: Truncated[]; firstHeadingTag: string };

export const KEEP_CHARS = 12;
export const ALERT_MIN_WORDS = 4;
export const ALERT_FILLER = /^(?:error|oops|sorry|something went wrong)\b/i;

function inspect(): FrontDom {
  const q = window.__q;
  const main = document.querySelector("main");
  const out: FrontDom = { alerts: [], truncated: [], firstHeadingTag: "" };
  if (!main) return out;
  const heading = Array.from(main.querySelectorAll('h1, h2, h3, h4, h5, h6, [role="heading"]')).find((el) => el.checkVisibility());
  out.firstHeadingTag = heading ? heading.tagName.toLowerCase() : "";
  out.alerts = Array.from(main.querySelectorAll('[role="alert"]'))
    .filter((el) => q.shown(el))
    .map((el) => q.clean(el.textContent))
    .filter(Boolean);
  const canvas = document.createElement("canvas").getContext("2d");
  const range = document.createRange();
  for (const el of Array.from(main.querySelectorAll("*"))) {
    const s = getComputedStyle(el);
    if (s.textOverflow !== "ellipsis" || s.overflowX === "visible" || el.scrollWidth <= el.clientWidth) continue;
    if (!q.control(el) || !q.shown(el) || q.veiled(el)) continue;
    const text = q.clean(el.textContent);
    if (!text) continue;
    let ellipsis = parseFloat(s.fontSize) * 0.6;
    if (canvas) {
      canvas.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
      ellipsis = canvas.measureText("…").width;
    }
    const edge = el.getBoundingClientRect().left + el.clientLeft + el.clientWidth - parseFloat(s.paddingRight) - ellipsis;
    let visible = 0;
    let cut = false;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node && !cut; node = walker.nextNode()) {
      const value = node.nodeValue ?? "";
      for (let i = 0; i < value.length; i++) {
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const r = range.getBoundingClientRect();
        if (r.width === 0) continue;
        if (r.right > edge + 0.5) {
          cut = true;
          break;
        }
        visible++;
      }
    }
    out.truncated.push({ selector: q.sel(el), text: text.slice(0, 40), visible, length: text.length, exposed: q.fullText(el) });
  }
  return out;
}

export async function inspectFront(page: Page): Promise<FrontDom> {
  return page.evaluate(inspect);
}

export function alertFailures(alerts: string[]): string[] {
  const out: string[] = [];
  for (const text of alerts) {
    const words = text.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;
    if (ALERT_FILLER.test(text)) out.push(`alert opens with filler: "${text.slice(0, 60)}"`);
    if (words < ALERT_MIN_WORDS) out.push(`alert has ${words} words, needs ${ALERT_MIN_WORDS}: "${text.slice(0, 60)}"`);
  }
  return out;
}

export function truncationFailures(list: Truncated[]): string[] {
  const out: string[] = [];
  for (const t of list) {
    const need = Math.min(KEEP_CHARS, t.length);
    if (t.visible < need) out.push(`${t.selector} is truncated to ${t.visible} of ${t.length} characters, needs the first ${need}`);
    if (!t.exposed) out.push(`${t.selector} is truncated and its full text "${t.text}" is not in a title or accessible name`);
  }
  return out;
}
