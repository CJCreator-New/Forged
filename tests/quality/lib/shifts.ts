import type { Page } from "@playwright/test";

export type ShiftSource = { node: string; dx: number; dy: number; dw: number; dh: number };
export type Shift = { value: number; at: number; sources: ShiftSource[] };
export type ShiftLog = { entries: Shift[]; excluded: number; mark: number; flush: () => void };
export type ShiftReport = { total: number; load: number; act: number; excluded: number; count: number; top: string[] };

type RawSource = { node: Node | null; previousRect: DOMRectReadOnly; currentRect: DOMRectReadOnly };
type RawShift = PerformanceEntry & { value: number; hadRecentInput: boolean; sources?: RawSource[] };

declare global {
  interface Window {
    __shifts: ShiftLog;
  }
}

export const CPU_RATE = 4;
export const LATENCY_MS = 150;
export const API_DELAY_MS = 300;
export const ACT_DELAY_MS = 800;
export const CLS_LOAD_BUDGET = 0.05;
export const CLS_BUDGET = 0.1;

export function observeShifts(): void {
  const log: ShiftLog = { entries: [], excluded: 0, mark: -1, flush: () => {} };
  const take = (list: PerformanceEntryList) => {
    for (const entry of list as RawShift[]) {
      if (entry.hadRecentInput) {
        log.excluded += entry.value;
        continue;
      }
      log.entries.push({
        value: entry.value,
        at: Math.round(entry.startTime),
        sources: (entry.sources ?? []).map((s) => ({
          node: window.__q ? window.__q.sel(s.node) : "(unknown)",
          dx: Math.round(s.currentRect.x - s.previousRect.x),
          dy: Math.round(s.currentRect.y - s.previousRect.y),
          dw: Math.round(s.currentRect.width - s.previousRect.width),
          dh: Math.round(s.currentRect.height - s.previousRect.height),
        })),
      });
    }
  };
  const observer = new PerformanceObserver((list) => take(list.getEntries()));
  observer.observe({ type: "layout-shift", buffered: true });
  log.flush = () => take(observer.takeRecords());
  window.__shifts = log;
}

export async function slowDown(page: Page): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU_RATE });
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: LATENCY_MS, downloadThroughput: -1, uploadThroughput: -1 });
}

export async function markShifts(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.__shifts.flush();
    window.__shifts.mark = window.__shifts.entries.length;
  });
}

export async function readShifts(page: Page, quiet = 300): Promise<ShiftReport> {
  await page.waitForTimeout(quiet);
  const log = await page.evaluate(
    () =>
      new Promise<{ entries: Shift[]; excluded: number; mark: number }>((resolve) => {
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            window.__shifts.flush();
            resolve({ entries: window.__shifts.entries, excluded: window.__shifts.excluded, mark: window.__shifts.mark });
          }),
        );
      }),
  );
  const mark = log.mark < 0 ? log.entries.length : log.mark;
  const sum = (list: Shift[]) => list.reduce((acc, s) => acc + s.value, 0);
  const move = (s: ShiftSource) => `${s.node} moved ${s.dx},${s.dy}px resized ${s.dw},${s.dh}px`;
  const top = [...log.entries]
    .sort((a, b) => b.value - a.value)
    .slice(0, 3)
    .map((s) => `shift ${s.value.toFixed(4)} at ${s.at}ms: ${s.sources.slice(0, 3).map(move).join(" | ") || "no source nodes"}`);
  return {
    total: sum(log.entries),
    load: sum(log.entries.slice(0, mark)),
    act: sum(log.entries.slice(mark)),
    excluded: log.excluded,
    count: log.entries.length,
    top,
  };
}
