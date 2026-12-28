import type { Page } from "@playwright/test";
import { mockApi, type ApiTable, type Handler } from "../../e2e/helpers";
import { FIXED_NOW, baseTable } from "../../visual/mocks";
import type { State } from "../../visual/states";
import { hold } from "../../visual/states/types";
import { addKit } from "./kit";

export type Theme = "light" | "dark";

export type OpenOptions = {
  width: number;
  height?: number;
  theme?: Theme;
  apiDelay?: number;
  init?: (() => void)[];
  loaded?: (page: Page) => Promise<void>;
};

export type Opened = { unmocked: () => string[]; calls: { key: string; body: unknown }[] };

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function delayed(table: ApiTable, ms: number): ApiTable {
  const out: ApiTable = {};
  for (const [key, entry] of Object.entries(table)) {
    if (entry === hold) {
      out[key] = entry;
      continue;
    }
    const handler: Handler = async (route, body) => {
      await wait(ms);
      if (typeof entry === "function") return (entry as Handler)(route, body);
      await route.fulfill({ json: entry });
      return undefined;
    };
    out[key] = handler;
  }
  return out;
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

export async function settle(page: Page, state: State, loaded?: (page: Page) => Promise<void>): Promise<void> {
  const idle = state.settle !== false;
  if (idle) await page.waitForLoadState("networkidle");
  if (loaded) await loaded(page);
  if (state.act) await state.act(page);
  if (idle) await page.waitForLoadState("networkidle");
  await page.evaluate(async () => {
    await document.fonts.ready;
    document.querySelectorAll("nextjs-portal").forEach((el) => el.remove());
  });
  await calm(page);
}

export async function openState(page: Page, state: State, opts: OpenOptions): Promise<Opened> {
  const theme = opts.theme ?? "light";
  const table: ApiTable = { ...baseTable(), ...(state.table ?? {}) };
  await page.clock.setFixedTime(FIXED_NOW);
  await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
  await page.addInitScript((t) => window.localStorage.setItem("postline-theme", t), theme);
  await addKit(page);
  for (const script of opts.init ?? []) await page.addInitScript(script);
  await page.setViewportSize({ width: opts.width, height: opts.height ?? 900 });
  const calls = await mockApi(page, opts.apiDelay ? delayed(table, opts.apiDelay) : table);
  await page.goto(state.path);
  await settle(page, state, opts.loaded);
  return { calls, unmocked: () => Array.from(new Set(calls.filter((c) => !(c.key in table)).map((c) => c.key))) };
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
