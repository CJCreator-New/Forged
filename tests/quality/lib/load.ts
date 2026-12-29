import { test, type Page } from "@playwright/test";
import { mockApi, type ApiTable, type Handler } from "../../e2e/helpers";
import { FIXED_NOW, baseTable } from "../../visual/mocks";
import type { State } from "../../visual/states";
import { hold } from "../../visual/states/types";
import { addKit, type Pulse } from "./kit";

export type Theme = "light" | "dark";

export type OpenOptions = {
  width: number;
  height?: number;
  theme?: Theme;
  apiDelay?: number;
  actDelay?: number;
  init?: (() => void)[];
  loaded?: (page: Page) => Promise<void>;
};

export type Opened = {
  calls: { key: string; body: unknown }[];
  unmocked: () => string[];
  unsettled: string[];
  again: () => Promise<void>;
};

type Traffic = { pending: number; phase: "load" | "act"; unsettled: string[] };

const PATIENCE_MS = 15_000;
const HELD_PATIENCE_MS = 4000;
const HYDRATE_MS = 8000;
const GAP_MS = 50;
const STEADY_SAMPLES = 3;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function watched(table: ApiTable, heldKeys: Set<string>, traffic: Traffic, delay: (phase: Traffic["phase"]) => number): ApiTable {
  const out: ApiTable = {};
  for (const [key, entry] of Object.entries(table)) {
    if (entry === hold || heldKeys.has(key)) {
      out[key] = entry;
      continue;
    }
    const handler: Handler = async (route, body) => {
      traffic.pending++;
      try {
        const ms = delay(traffic.phase);
        if (ms > 0) await wait(ms);
        const result = typeof entry === "function" ? await (entry as Handler)(route, body) : entry;
        if (result !== undefined) await route.fulfill({ json: result });
      } finally {
        traffic.pending--;
      }
      return undefined;
    };
    out[key] = handler;
  }
  return out;
}

async function sample(page: Page): Promise<Pulse | null> {
  try {
    return await page.evaluate(async () => {
      const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      await frame();
      await frame();
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      return window.__q.pulse();
    });
  } catch {
    return null;
  }
}

async function quiet(page: Page, traffic: Traffic, label: string, patience: number): Promise<void> {
  const started = Date.now();
  let last = "";
  let same = 0;
  let waits = ["page"];
  while (Date.now() - started < patience) {
    const pulse = await sample(page);
    if (pulse) {
      waits = [...pulse.waits];
      if (traffic.pending > 0) waits.push(`${traffic.pending} mock`);
      if (pulse.raw > 0 && Date.now() - started < HYDRATE_MS) waits.push(`${pulse.raw} unhydrated`);
      same = waits.length === 0 && pulse.stamp === last ? same + 1 : 0;
      if (waits.length === 0 && same < STEADY_SAMPLES) waits = ["changing"];
      last = pulse.stamp;
      if (same >= STEADY_SAMPLES) return;
    }
    await wait(GAP_MS);
  }
  const reason = `${label}: ${waits.join(", ")}`;
  traffic.unsettled.push(reason);
  test.info().annotations.push({ type: "quality:unsettled", description: reason });
  console.log(`[quality:load] ${test.info().title} did not settle within ${patience}ms ${reason}`);
}

export async function calm(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    await frame();
    await frame();
    for (let round = 0; round < 5; round++) {
      const running = document.getAnimations().filter((a) => a.playState === "running" && Number.isFinite(Number(a.effect?.getComputedTiming().endTime)));
      if (running.length === 0) return;
      await Promise.race([Promise.all(running.map((a) => a.finished.catch(() => null))), new Promise((resolve) => setTimeout(resolve, 400))]);
      await frame();
    }
  });
}

async function settle(page: Page, state: State, traffic: Traffic, loaded?: (page: Page) => Promise<void>): Promise<void> {
  const idle = state.settle !== false;
  const patience = idle ? PATIENCE_MS : HELD_PATIENCE_MS;
  traffic.phase = "load";
  if (idle) await page.waitForLoadState("networkidle");
  await quiet(page, traffic, "before act", patience);
  if (loaded) await loaded(page);
  if (state.act) {
    traffic.phase = "act";
    await state.act(page);
    if (idle) await page.waitForLoadState("networkidle");
    await quiet(page, traffic, "after act", patience);
  }
  await page.evaluate(async () => {
    await document.fonts.ready;
    document.querySelectorAll("nextjs-portal").forEach((el) => el.remove());
  });
  await calm(page);
}

export async function openState(page: Page, state: State, opts: OpenOptions): Promise<Opened> {
  const theme = opts.theme ?? "light";
  const table: ApiTable = { ...baseTable(), ...(state.table ?? {}) };
  const held = Array.from(new Set([...Object.keys(table).filter((key) => table[key] === hold), ...(state.held ?? [])]));
  const traffic: Traffic = { pending: 0, phase: "load", unsettled: [] };
  const delay = (phase: Traffic["phase"]) => (phase === "act" ? (opts.actDelay ?? opts.apiDelay ?? 0) : (opts.apiDelay ?? 0));
  await page.clock.setFixedTime(FIXED_NOW);
  await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
  await page.addInitScript((t) => window.localStorage.setItem("postline-theme", t), theme);
  await addKit(page, held);
  for (const script of opts.init ?? []) await page.addInitScript(script);
  await page.setViewportSize({ width: opts.width, height: opts.height ?? 900 });
  const calls = await mockApi(page, watched(table, new Set(held), traffic, delay));
  await page.goto(state.path);
  await settle(page, state, traffic, opts.loaded);
  return {
    calls,
    unmocked: () => Array.from(new Set(calls.filter((c) => !(c.key in table)).map((c) => c.key))),
    unsettled: traffic.unsettled,
    again: async () => {
      await page.reload();
      await settle(page, state, traffic, opts.loaded);
    },
  };
}

export async function resize(page: Page, width: number, height: number): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.waitForFunction(([w, h]) => window.innerWidth === w && window.innerHeight === h, [width, height] as const);
  await page.evaluate(() => window.scrollTo(0, 0));
  await calm(page);
}

export async function setTheme(page: Page, theme: Theme, forced = false): Promise<void> {
  await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce", forcedColors: forced ? "active" : "none" });
  await page.evaluate((t) => {
    window.localStorage.setItem("postline-theme", t);
    document.documentElement.setAttribute("data-theme", t);
  }, theme);
  await calm(page);
}

export function screenOf(name: string): string {
  return name.split("-")[0];
}

export function kindsOf(name: string): string[] {
  const tokens = name.split("-").slice(1);
  if (tokens.length === 0) return [];
  return Array.from(new Set([tokens[0], tokens[tokens.length - 1]]));
}
