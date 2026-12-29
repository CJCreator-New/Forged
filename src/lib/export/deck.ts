import { promises as fs } from "node:fs";
import path from "node:path";
import { ZipArchive } from "archiver";
import type { Platform } from "../store/daily";
import { resolveContentPath } from "../store/paths";
import {
  ExportNotFoundError,
  ExportValidationError,
  isEnoent,
  resolveDeckRelativePaths,
  resolveRendersRelativeDir,
  validatePostTarget,
} from "./shared";

export interface ExportDeckInput {
  date: unknown;
  channel: unknown;
  week?: unknown;
  scope?: unknown;
}

export interface ExportDeckResult {
  date: string;
  channel: Platform;
  week?: string;
  deckPath: string | null;
  rendersDir: string;
  pngs: string[];
  pdf: string | null;
  altPath: string | null;
  altText: string;
}

export interface SlideLike {
  title?: unknown;
  body?: unknown;
}

export function formatDeckAltText(slides: SlideLike[]): string {
  return slides
    .map((s, i) => {
      const title = typeof s.title === "string" ? s.title.trim() : "";
      const rawBody = typeof s.body === "string" ? s.body : "";
      const body = rawBody
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .join(" ");
      return `Slide ${i + 1}: ${title}.${body ? ` ${body}` : ""}`;
    })
    .join("\n");
}

async function readDeckSlides(candidates: string[]): Promise<{ deckPath: string; slides: SlideLike[] } | null> {
  for (const rel of candidates) {
    try {
      const raw = await fs.readFile(resolveContentPath(rel), "utf8");
      let parsed: { slides?: unknown };
      try {
        parsed = JSON.parse(raw) as { slides?: unknown };
      } catch {
        throw new ExportValidationError(`Invalid JSON in deck file: content/${rel}.`);
      }
      const slides = Array.isArray(parsed?.slides) ? (parsed.slides as SlideLike[]) : [];
      return { deckPath: rel, slides };
    } catch (err) {
      if (isEnoent(err)) continue;
      throw err;
    }
  }
  return null;
}

export async function exportDeck(input: ExportDeckInput): Promise<ExportDeckResult> {
  const target = validatePostTarget(input);
  const deckCandidates = resolveDeckRelativePaths(target);
  const rendersDir = resolveRendersRelativeDir(target);

  const deckInfo = await readDeckSlides(deckCandidates);

  let renderEntries: string[] = [];
  try {
    const dirents = await fs.readdir(resolveContentPath(rendersDir), { withFileTypes: true });
    renderEntries = dirents.filter((d) => d.isFile()).map((d) => d.name);
  } catch (err) {
    if (!isEnoent(err)) throw err;
  }

  const sortedEntries = [...renderEntries].sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }),
  );

  const pngs = sortedEntries
    .filter((name) => name.toLowerCase().endsWith(".png"))
    .map((name) => `${rendersDir}/${name}`);

  const pdfName = sortedEntries.find((name) => name.toLowerCase().endsWith(".pdf"));
  const pdf = pdfName ? `${rendersDir}/${pdfName}` : null;

  const altFile = sortedEntries.find((name) => name.toLowerCase() === "alt.txt");
  const altPath = altFile ? `${rendersDir}/${altFile}` : null;

  if (!deckInfo && pngs.length === 0 && !pdf && !altPath) {
    throw new ExportNotFoundError(
      `No deck or rendered assets found for ${target.date} (${target.channel})${target.week ? ` in ${target.week}` : ""}.`,
    );
  }

  let altText = "";
  if (altPath) {
    altText = (await fs.readFile(resolveContentPath(altPath), "utf8")).trimEnd();
  } else if (deckInfo && deckInfo.slides.length > 0) {
    altText = formatDeckAltText(deckInfo.slides);
  }

  return {
    date: target.date,
    channel: target.channel,
    ...(target.week ? { week: target.week } : {}),
    deckPath: deckInfo?.deckPath ?? null,
    rendersDir,
    pngs,
    pdf,
    altPath,
    altText,
  };
}

export async function exportDeckZipBuffer(input: ExportDeckInput): Promise<{
  result: ExportDeckResult;
  buffer: Buffer;
}> {
  const result = await exportDeck(input);

  const archive = new ZipArchive({ zlib: { level: 9 } });
  const chunks: Buffer[] = [];

  const done = new Promise<Buffer>((resolve, reject) => {
    archive.on("data", (chunk: Buffer) => chunks.push(chunk));
    archive.on("error", (err) => reject(err));
    archive.on("end", () => resolve(Buffer.concat(chunks)));
  });

  for (const relPng of result.pngs) {
    const data = await fs.readFile(resolveContentPath(relPng));
    archive.append(data, { name: path.posix.basename(relPng) });
  }
  if (result.pdf) {
    const data = await fs.readFile(resolveContentPath(result.pdf));
    archive.append(data, { name: path.posix.basename(result.pdf) });
  }
  if (result.altText) {
    archive.append(`${result.altText}\n`, { name: "alt.txt" });
  }

  const [buffer] = await Promise.all([done, archive.finalize()]);
  return { result, buffer };
}
