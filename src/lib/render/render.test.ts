import fs from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const flags = vi.hoisted(() => ({
  carousel: false,
  logo: { enabled: false, corner: "top-right", size: "small", opacity: 1, all_slides: false },
}));
vi.mock("../features/flags", () => ({
  carouselRender: () => flags.carousel,
  logo: () => flags.logo,
}));

const page = vi.hoisted(() => ({
  setContent: vi.fn<(html: string, opts?: unknown) => Promise<void>>(async () => {}),
  setViewportSize: vi.fn(async () => {}),
  screenshot: vi.fn<(opts?: { path?: string; type?: string }) => Promise<Buffer>>(async () => Buffer.from("")),
  pdf: vi.fn(async () => Buffer.from("")),
  close: vi.fn(async () => {}),
}));
const browser = vi.hoisted(() => ({
  newPage: vi.fn(async () => page),
  close: vi.fn(async () => {}),
  isConnected: vi.fn(() => true),
}));
const launch = vi.hoisted(() => vi.fn(async () => browser));
vi.mock("playwright", () => ({ chromium: { launch } }));

import { closeBrowserPool, renderDeck } from "./render";
import { exportWeekZip } from "../export";
import { writeMarkdown } from "../store/markdown";
import { resolveContentPath } from "../store/paths";
import { sampleDeck } from "./fixtures";

const DATE = "2099-01-01";
const WEEK_DATE = "2098-01-06";
const WEEK = "2098-W01";
const dayDir = () => resolveContentPath(`daily/${DATE}`);
const weekDir = () => resolveContentPath(`weeks/${WEEK}`);

beforeEach(() => {
  flags.carousel = true;
  vi.clearAllMocks();
});
afterEach(async () => {
  await closeBrowserPool();
  fs.rmSync(dayDir(), { recursive: true, force: true });
  fs.rmSync(weekDir(), { recursive: true, force: true });
});

describe("renderDeck", () => {
  it("skips and launches no browser when the switch is off", async () => {
    flags.carousel = false;
    const r = await renderDeck({ date: DATE, deck: sampleDeck("linkedin") });
    expect(r).toEqual({ skipped: true, reason: "carousel_render is off" });
    expect(launch).not.toHaveBeenCalled();
  });

  it("renders 7 PNGs, a PDF for linkedin, and 7 alt lines, pooling browser across calls", async () => {
    const r = await renderDeck({ date: DATE, deck: sampleDeck("linkedin") });
    expect(r.skipped).toBe(false);
    expect(page.screenshot).toHaveBeenCalledTimes(7);
    expect(page.pdf).toHaveBeenCalledTimes(1);
    expect(launch).toHaveBeenCalledTimes(1);
    expect(page.close).toHaveBeenCalledTimes(1);
    if (r.skipped) return;
    expect(r.files).toContain(`daily/${DATE}/renders/linkedin/deck.pdf`);
    const alt = fs.readFileSync(resolveContentPath(`daily/${DATE}/renders/linkedin/alt.txt`), "utf8");
    expect(alt.trim().split("\n")).toHaveLength(7);
    expect(alt.startsWith("Slide 1: ")).toBe(true);

    await renderDeck({ date: DATE, deck: sampleDeck("instagram") });
    expect(launch).toHaveBeenCalledTimes(1);
    expect(page.close).toHaveBeenCalledTimes(2);
    await closeBrowserPool();
    expect(browser.close).toHaveBeenCalledTimes(1);
  });

  it("makes no PDF for instagram", async () => {
    await renderDeck({ date: DATE, deck: sampleDeck("instagram") });
    expect(page.screenshot).toHaveBeenCalledTimes(7);
    expect(page.pdf).not.toHaveBeenCalled();
  });

  it("closes the page even when a screenshot throws", async () => {
    page.screenshot.mockRejectedValueOnce(new Error("boom"));
    await expect(renderDeck({ date: DATE, deck: sampleDeck("linkedin") })).rejects.toThrow("boom");
    expect(page.close).toHaveBeenCalledTimes(1);
  });

  it("leaves no broken output folder or temp folder when a render fails halfway, allowing a retry", async () => {
    const rendersRoot = resolveContentPath(`daily/${DATE}/renders`);
    const targetDir = resolveContentPath(`daily/${DATE}/renders/linkedin`);
    let calls = 0;
    try {
      page.screenshot.mockImplementation(async (opts?: { path?: string }) => {
        calls += 1;
        if (opts?.path) fs.writeFileSync(opts.path, "png");
        if (calls === 3) throw new Error("halfway failure");
        return Buffer.from("");
      });

      await expect(renderDeck({ date: DATE, deck: sampleDeck("linkedin") })).rejects.toThrow("halfway failure");
      expect(fs.existsSync(targetDir)).toBe(false);
      expect(fs.existsSync(rendersRoot) ? fs.readdirSync(rendersRoot) : []).toEqual([]);

      page.screenshot.mockImplementation(async (opts?: { path?: string }) => {
        if (opts?.path) fs.writeFileSync(opts.path, "png");
        return Buffer.from("");
      });
      const retry = await renderDeck({ date: DATE, deck: sampleDeck("linkedin") });
      expect(retry.skipped).toBe(false);
      expect(fs.existsSync(targetDir)).toBe(true);
      expect(fs.readdirSync(rendersRoot)).toEqual(["linkedin"]);
      expect(fs.existsSync(resolveContentPath(`daily/${DATE}/renders/linkedin/alt.txt`))).toBe(true);
    } finally {
      page.screenshot.mockImplementation(async () => Buffer.from(""));
    }
  });

  it("replaces an empty existing render folder when a render succeeds", async () => {
    const targetDir = resolveContentPath(`daily/${DATE}/renders/instagram`);
    fs.mkdirSync(targetDir, { recursive: true });
    const r = await renderDeck({ date: DATE, deck: sampleDeck("instagram") });
    expect(r.skipped).toBe(false);
    expect(fs.existsSync(resolveContentPath(`daily/${DATE}/renders/instagram/alt.txt`))).toBe(true);
  });

  it("still closes the pooled browser after idle timeout when opening a page fails", async () => {
    browser.newPage.mockRejectedValueOnce(new Error("no page"));
    await expect(renderDeck({ date: DATE, deck: sampleDeck("instagram") }, { idleTimeoutMs: 25 })).rejects.toThrow(
      "no page",
    );
    await new Promise((r) => setTimeout(r, 60));
    expect(browser.close).toHaveBeenCalledTimes(1);
  });

  it("serializes concurrent renderDeck calls on a single pooled browser", async () => {
    const [r1, r2] = await Promise.all([
      renderDeck({ date: DATE, deck: sampleDeck("linkedin") }),
      renderDeck({ date: DATE, deck: sampleDeck("instagram") }),
    ]);
    expect(r1.skipped).toBe(false);
    expect(r2.skipped).toBe(false);
    expect(launch).toHaveBeenCalledTimes(1);
    expect(page.close).toHaveBeenCalledTimes(2);
  });

  it("closes the pooled browser after idle timeout", async () => {
    await renderDeck({ date: DATE, deck: sampleDeck("instagram") }, { idleTimeoutMs: 25 });
    expect(browser.close).not.toHaveBeenCalled();
    await new Promise((r) => setTimeout(r, 60));
    expect(browser.close).toHaveBeenCalledTimes(1);
  });

  it("refuses an emoji before launching the browser", async () => {
    const deck = sampleDeck("linkedin");
    deck.slides[1].title = "Fast \u{1F680}";
    await expect(renderDeck({ date: DATE, deck })).rejects.toThrow();
    expect(launch).not.toHaveBeenCalled();
  });

  it("refuses an em dash before launching the browser", async () => {
    const deck = sampleDeck("linkedin");
    deck.slides[2].body = "one — two";
    await expect(renderDeck({ date: DATE, deck })).rejects.toThrow();
    expect(launch).not.toHaveBeenCalled();
  });

  it("stops when the render folder already has files", async () => {
    const dir = resolveContentPath(`daily/${DATE}/renders/linkedin`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(`${dir}/slide-01.png`, "x");
    await expect(renderDeck({ date: DATE, deck: sampleDeck("linkedin") })).rejects.toThrow(/already has files/);
    expect(launch).not.toHaveBeenCalled();
    expect(fs.readFileSync(`${dir}/slide-01.png`, "utf8")).toBe("x");
  });

  it("rejects a channel outside the allow-list", async () => {
    const deck = { ...sampleDeck("linkedin"), channel: "tiktok" };
    await expect(renderDeck({ date: DATE, deck })).rejects.toThrow();
    expect(launch).not.toHaveBeenCalled();
  });

  it("passes resolved icon SVGs into the slide and deck HTML", async () => {
    const deck = { ...sampleDeck("linkedin"), icons_on: true };
    await renderDeck({ date: DATE, deck });
    const html = page.setContent.mock.calls.map((call) => call[0]);
    expect(html).toHaveLength(8);
    expect(html[0]).toContain('<div class="icon"><svg');
    expect(html[4]).not.toContain('class="icon"');
    expect(html[7].match(/<div class="icon">/g)).toHaveLength(6);
  });

  it("renders with no error and no logo tag when the logo file is missing", async () => {
    flags.logo.enabled = true;
    const deck = { ...sampleDeck("linkedin"), logo_on: true };
    const r = await renderDeck({ date: DATE, deck, logoPath: "assets/no-such-logo.png" });
    expect(r.skipped).toBe(false);
    for (const call of page.setContent.mock.calls) {
      expect(call[0]).not.toContain('class="logo"');
    }
    flags.logo.enabled = false;
  });

  it("saves week carousel renders under the week path and includes slide images in the week ZIP", async () => {
    await writeMarkdown(`weeks/${WEEK}/days/${WEEK_DATE}/instagram.md`, {
      data: {
        id: `${WEEK_DATE}-instagram`,
        platform: "instagram",
        status: "draft",
        format: "carousel",
        review_required: false,
        lint: { hard: [], soft: [] },
      },
      body: "\nValid carousel caption for week export.\n",
    });

    page.screenshot.mockImplementation(async (opts?: { path?: string }) => {
      if (opts?.path) fs.writeFileSync(opts.path, Buffer.from("slide-png"));
      return Buffer.from("slide-png");
    });

    const r = await renderDeck({ date: WEEK_DATE, week: WEEK, deck: sampleDeck("instagram") });
    expect(r.skipped).toBe(false);
    if (r.skipped) return;
    expect(r.files).toContain(`weeks/${WEEK}/days/${WEEK_DATE}/renders/instagram/slide-01.png`);
    expect(r.files).toContain(`weeks/${WEEK}/days/${WEEK_DATE}/renders/instagram/alt.txt`);
    expect(fs.existsSync(resolveContentPath(`weeks/${WEEK}/days/${WEEK_DATE}/renders/instagram/slide-01.png`))).toBe(true);
    expect(fs.existsSync(resolveContentPath(`daily/${WEEK_DATE}/renders/instagram/slide-01.png`))).toBe(false);

    const exported = await exportWeekZip(WEEK);
    expect(exported.exportedDecks).toHaveLength(1);
    expect(exported.exportedDecks[0].pngs).toContain(`weeks/${WEEK}/days/${WEEK_DATE}/renders/instagram/slide-01.png`);
    expect(exported.buffer.length).toBeGreaterThan(0);
    expect(exported.buffer.includes(Buffer.from(`days/${WEEK_DATE}/renders/instagram/slide-01.png`))).toBe(true);
  });
});
