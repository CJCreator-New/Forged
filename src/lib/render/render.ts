import fs from "node:fs";
import path from "node:path";
import { chromium, type Browser } from "playwright";
import { CHANNELS, validateDeck, type Deck } from "../deck";
import { carouselRender, logo as logoFlag } from "../features/flags";
import { UnprocessableError } from "../http/errors";
import { hasEmDash, hasEmoji } from "../linter";
import { LOGO_ASSET_PATHS, validateLogoFile } from "../assets/logo";
import { resolveIconSvgs } from "../icons";
import { assertWeek } from "../schemas/calendar";
import { DECK_HASH_FILE, deckHash } from "../store/decks";
import { resolveContentPath } from "../store/paths";
import { buildDeckHtml, buildSlideHtml, type HtmlOptions, type LogoRenderOptions } from "./html";

export type RenderResult =
  | { skipped: true; reason: string }
  | { skipped: false; files: string[] };

export interface RenderInput {
  date: string;
  deck: unknown;
  logoPath?: string;
  week?: string;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_IDLE_TIMEOUT_MS = 60_000;

let pooledBrowser: Browser | null = null;
let browserLaunchPromise: Promise<Browser> | null = null;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
let renderQueue: Promise<void> = Promise.resolve();

function clearIdleTimer(): void {
  if (idleTimer !== null) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
}

function scheduleIdleClose(idleMs = DEFAULT_IDLE_TIMEOUT_MS): void {
  clearIdleTimer();
  idleTimer = setTimeout(() => {
    idleTimer = null;
    void closeBrowserPool();
  }, idleMs);
  idleTimer.unref?.();
}

export async function closeBrowserPool(): Promise<void> {
  clearIdleTimer();
  const browser = pooledBrowser;
  pooledBrowser = null;
  browserLaunchPromise = null;
  if (browser) {
    await browser.close().catch(() => {});
  }
}

async function getPooledBrowser(): Promise<Browser> {
  clearIdleTimer();
  if (pooledBrowser) {
    const connected = typeof pooledBrowser.isConnected === "function" ? pooledBrowser.isConnected() : true;
    if (connected) return pooledBrowser;
    pooledBrowser = null;
  }
  if (!browserLaunchPromise) {
    browserLaunchPromise = chromium
      .launch({ headless: true })
      .then((b) => {
        pooledBrowser = b;
        browserLaunchPromise = null;
        return b;
      })
      .catch((err) => {
        browserLaunchPromise = null;
        throw err;
      });
  }
  return browserLaunchPromise;
}

function enqueueRender<T>(fn: () => Promise<T>): Promise<T> {
  const run = renderQueue.then(fn, fn);
  renderQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function altText(deck: Deck): string {
  return deck.slides
    .map((s, i) => {
      const body = s.body.split("\n").map((l) => l.trim()).filter(Boolean).join(" ");
      return `Slide ${i + 1}: ${s.title}.${body ? ` ${body}` : ""}`;
    })
    .join("\n");
}

function checkText(deck: Deck): void {
  deck.slides.forEach((s, i) => {
    for (const text of [s.title, s.body]) {
      if (hasEmoji(text)) throw new UnprocessableError(`Slide ${i + 1} contains an emoji. Render refused.`);
      if (hasEmDash(text)) throw new UnprocessableError(`Slide ${i + 1} contains an em dash. Render refused.`);
    }
  });
}

function pngAspect(buf: Buffer): number {
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  return h > 0 ? w / h : 1;
}

function svgAspect(text: string): number {
  const vb = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(text);
  if (vb && Number(vb[2]) > 0) return Number(vb[1]) / Number(vb[2]);
  const w = /\swidth\s*=\s*["']([\d.]+)/i.exec(text);
  const h = /\sheight\s*=\s*["']([\d.]+)/i.exec(text);
  if (w && h && Number(h[1]) > 0) return Number(w[1]) / Number(h[1]);
  return 1;
}

function loadLogo(deck: Deck, logoPath?: string): LogoRenderOptions | null {
  const cfg = logoFlag();
  if (!deck.logo_on || !cfg.enabled) return null;
  const candidates = logoPath ? [logoPath] : LOGO_ASSET_PATHS;
  for (const rel of candidates) {
    try {
      const abs = resolveContentPath(rel);
      if (!fs.existsSync(abs)) continue;
      const buf = fs.readFileSync(abs);
      const check = validateLogoFile({ name: path.basename(abs), sizeBytes: buf.length, head: buf });
      if (!check.ok) return null;
      const aspect = check.kind === "png" ? pngAspect(buf) : svgAspect(buf.toString("utf8"));
      const mime = check.kind === "png" ? "image/png" : "image/svg+xml";
      return {
        dataUrl: `data:${mime};base64,${buf.toString("base64")}`,
        aspect,
        corner: cfg.corner as LogoRenderOptions["corner"],
        size: cfg.size as LogoRenderOptions["size"],
        opacity: cfg.opacity,
        allSlides: cfg.all_slides,
      };
    } catch {
      return null;
    }
  }
  return null;
}

export async function renderDeck(input: RenderInput, opts: { idleTimeoutMs?: number } = {}): Promise<RenderResult> {
  if (!carouselRender()) return { skipped: true, reason: "carousel_render is off" };

  if (!DATE_RE.test(input.date)) throw new UnprocessableError("Date must look like 2026-11-24.");
  const week = input.week !== undefined && input.week !== "" ? assertWeek(input.week) : undefined;
  const checked = validateDeck(input.deck);
  if (!checked.ok) throw new UnprocessableError(`Deck is not valid: ${checked.errors.join(" ")}`);
  const deck = checked.deck;
  if (!(CHANNELS as readonly string[]).includes(deck.channel)) {
    throw new UnprocessableError(`Channel "${deck.channel}" is not allowed.`);
  }
  checkText(deck);

  return enqueueRender(async () => {
    const rendersBase = week
      ? `weeks/${week}/days/${input.date}/renders`
      : `daily/${input.date}/renders`;
    const relDir = `${rendersBase}/${deck.channel}`;
    const dir = resolveContentPath(relDir);
    if (fs.existsSync(dir) && fs.readdirSync(dir).length > 0) {
      throw new UnprocessableError(`Render folder already has files: content/${relDir}. Nothing was changed.`);
    }

    const htmlOptions: HtmlOptions = {
      logo: loadLogo(deck, input.logoPath),
      icons: resolveIconSvgs(deck.icons_on ? deck.slides.map((s) => s.icon) : []),
    };
    const slideHtml = deck.slides.map((_s, i) => buildSlideHtml(deck, i, htmlOptions));
    const deckHtml = deck.channel === "linkedin" ? buildDeckHtml(deck, htmlOptions) : "";

    fs.mkdirSync(path.dirname(dir), { recursive: true });
    const tmpName = `.${deck.channel}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const tmpRelDir = `${rendersBase}/${tmpName}`;
    const tmpDir = resolveContentPath(tmpRelDir);
    fs.mkdirSync(tmpDir, { recursive: true });
    const files: string[] = [];
    const rel = (name: string) => `${relDir}/${name}`;
    const tmpRel = (name: string) => `${tmpRelDir}/${name}`;
    let committed = false;

    try {
      let page: Awaited<ReturnType<Browser["newPage"]>>;
      try {
        page = await (await getPooledBrowser()).newPage();
      } catch (err) {
        scheduleIdleClose(opts.idleTimeoutMs ?? DEFAULT_IDLE_TIMEOUT_MS);
        throw err;
      }
      try {
        await page.setViewportSize({ width: deck.size.w, height: deck.size.h });
        for (let i = 0; i < slideHtml.length; i++) {
          const name = `slide-${String(i + 1).padStart(2, "0")}.png`;
          await page.setContent(slideHtml[i], { waitUntil: "load" });
          await page.screenshot({ path: resolveContentPath(tmpRel(name)), type: "png" });
          files.push(rel(name));
        }
        if (deck.channel === "linkedin") {
          await page.setContent(deckHtml, { waitUntil: "load" });
          await page.pdf({
            path: resolveContentPath(tmpRel("deck.pdf")),
            width: `${deck.size.w}px`,
            height: `${deck.size.h}px`,
            printBackground: true,
            margin: { top: "0", right: "0", bottom: "0", left: "0" },
          });
          files.push(rel("deck.pdf"));
        }
      } finally {
        if (typeof page.close === "function") {
          await page.close().catch(() => {});
        }
        scheduleIdleClose(opts.idleTimeoutMs ?? DEFAULT_IDLE_TIMEOUT_MS);
      }

      fs.writeFileSync(resolveContentPath(tmpRel("alt.txt")), altText(deck) + "\n", { encoding: "utf8", flag: "wx" });
      files.push(rel("alt.txt"));
      fs.writeFileSync(resolveContentPath(tmpRel(DECK_HASH_FILE)), `${deckHash(deck)}\n`, "utf8");

      if (fs.existsSync(dir)) {
        if (fs.readdirSync(dir).length > 0) {
          throw new UnprocessableError(`Render folder already has files: content/${relDir}. Nothing was changed.`);
        }
        fs.rmdirSync(dir);
      }
      fs.renameSync(tmpDir, dir);
      committed = true;
      return { skipped: false, files };
    } finally {
      if (!committed) {
        try {
          fs.rmSync(tmpDir, { recursive: true, force: true });
        } catch {}
      }
    }
  });
}
