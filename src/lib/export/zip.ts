import { promises as fs } from "node:fs";
import path from "node:path";
import { ZipArchive } from "archiver";
import { PLATFORMS, type Platform } from "../store/daily";
import { formatMarkdown, readMarkdown, writeMarkdown, type MarkdownDoc } from "../store/markdown";
import { resolveContentPath } from "../store/paths";
import { listWeekDays, weekExists, weekPostPath } from "../store/weeks";
import { exportDeck, type ExportDeckResult } from "./deck";
import {
  ExportBlockedError,
  ExportNotFoundError,
  assertWeek,
  evaluatePostExportGate,
  isEnoent,
  type ExportGateResult,
} from "./shared";

export interface ExportWeekOptions {
  strict?: boolean;
}

export interface ExportedWeekPost {
  date: string;
  platform: Platform;
  zipPath: string;
  contentPath: string;
  softWarnings: string[];
  reviewRequired: boolean;
  reviewed: boolean;
  markdown: string;
}

export interface BlockedWeekPost {
  date: string;
  platform: Platform;
  contentPath: string;
  reasons: string[];
  hardFails: string[];
  reviewBlocked: boolean;
}

export interface SkippedWeekDeck {
  date: string;
  channel: Platform;
  deckPath: string | null;
  rendersDir: string;
  reason: string;
}

export interface ExportWeekResult {
  week: string;
  buffer: Buffer;
  readme: string;
  exportedPosts: ExportedWeekPost[];
  blockedPosts: BlockedWeekPost[];
  exportedDecks: ExportDeckResult[];
  skippedDecks: SkippedWeekDeck[];
  warnings: string[];
}

function buildWeekReadme(input: {
  week: string;
  exportedAt: string;
  exportedPosts: ExportedWeekPost[];
  blockedPosts: BlockedWeekPost[];
  exportedDecks: ExportDeckResult[];
  skippedDecks: SkippedWeekDeck[];
}): string {
  const { week, exportedAt, exportedPosts, blockedPosts, exportedDecks, skippedDecks } = input;
  const totalPosts = exportedPosts.length + blockedPosts.length;

  const lines: string[] = [
    `# Postline Week Export: ${week}`,
    "",
    `- Exported: ${exportedAt}`,
    `- Total posts found: ${totalPosts}`,
    `- Exported posts: ${exportedPosts.length}`,
    `- Blocked / skipped posts: ${blockedPosts.length}`,
    `- Carousel decks: ${exportedDecks.length}`,
    `- Skipped outdated decks: ${skippedDecks.length}`,
    "",
    "## Exported Posts",
    "",
  ];

  if (exportedPosts.length === 0) {
    lines.push("No exportable posts in this week.", "");
  } else {
    lines.push("| Date | Platform | File | Lint | Review |");
    lines.push("|---|---|---|---|---|");
    for (const post of exportedPosts) {
      const lintSummary =
        post.softWarnings.length > 0 ? `pass (${post.softWarnings.length} soft)` : "pass";
      const reviewSummary = post.reviewRequired ? (post.reviewed ? "reviewed" : "required") : "not required";
      lines.push(`| ${post.date} | ${post.platform} | \`${post.zipPath}\` | ${lintSummary} | ${reviewSummary} |`);
    }
    lines.push("");
  }

  lines.push("## Blocked / Skipped Posts", "");
  if (blockedPosts.length === 0) {
    lines.push("None.", "");
  } else {
    for (const blocked of blockedPosts) {
      lines.push(`- **${blocked.date} (${blocked.platform})** (\`${blocked.contentPath}\`): ${blocked.reasons.join(" ")}`);
    }
    lines.push("");
  }

  lines.push("## Carousel Decks", "");
  if (exportedDecks.length === 0) {
    lines.push("None.", "");
  } else {
    for (const deck of exportedDecks) {
      const parts = [`${deck.pngs.length} PNG(s)`];
      if (deck.pdf) parts.push("PDF");
      if (deck.altText) parts.push("alt.txt");
      lines.push(`- **${deck.date} (${deck.channel})**: ${parts.join(", ")}`);
    }
    lines.push("");
  }

  lines.push("## Skipped Outdated Decks", "");
  if (skippedDecks.length === 0) {
    lines.push("None.", "");
  } else {
    for (const skipped of skippedDecks) {
      lines.push(`- **${skipped.date} (${skipped.channel})**: ${skipped.reason}`);
    }
    lines.push("");
  }

  return lines.join("\n");
}

async function deckMtimeMs(deck: ExportDeckResult): Promise<number | undefined> {
  if (deck.deckPath) {
    return (await fs.stat(resolveContentPath(deck.deckPath))).mtimeMs;
  }
  const files = [...deck.pngs, ...(deck.pdf ? [deck.pdf] : []), ...(deck.altPath ? [deck.altPath] : [])];
  if (files.length === 0) return undefined;
  let newest = 0;
  for (const rel of files) {
    const stat = await fs.stat(resolveContentPath(rel));
    if (stat.mtimeMs > newest) newest = stat.mtimeMs;
  }
  return newest;
}

interface PendingPost {
  date: string;
  platform: Platform;
  contentPath: string;
  zipPath: string;
  doc: MarkdownDoc;
  gate: ExportGateResult;
}

export async function exportWeekZip(
  rawWeek: unknown,
  options: ExportWeekOptions = {},
): Promise<ExportWeekResult> {
  const week = assertWeek(rawWeek);
  if (!(await weekExists(week))) {
    throw new ExportNotFoundError(`Week ${week} not found.`);
  }

  const dates = await listWeekDays(week);

  const pendingExportable: PendingPost[] = [];
  const blockedPosts: BlockedWeekPost[] = [];
  const blockedKeys = new Set<string>();

  for (const date of dates) {
    for (const platform of PLATFORMS) {
      const contentPath = weekPostPath(week, date, platform);
      let doc: MarkdownDoc;
      try {
        doc = await readMarkdown(contentPath);
      } catch (err) {
        if (isEnoent(err)) continue;
        throw err;
      }

      const gate = evaluatePostExportGate(doc, platform);
      if (!gate.allowed) {
        blockedKeys.add(`${date}:${platform}`);
        blockedPosts.push({
          date,
          platform,
          contentPath,
          reasons: gate.reasons,
          hardFails: gate.hardFails,
          reviewBlocked: gate.reviewBlocked,
        });
        continue;
      }

      pendingExportable.push({
        date,
        platform,
        contentPath,
        zipPath: `days/${date}/${platform}.md`,
        doc,
        gate,
      });
    }
  }

  if (options.strict && blockedPosts.length > 0) {
    const summary = blockedPosts
      .map((b) => `${b.date} ${b.platform}: ${b.reasons.join(" ")}`)
      .join(" | ");
    throw new ExportBlockedError(`Strict week export blocked: ${summary}`, {
      reasons: blockedPosts.flatMap((b) => b.reasons),
      hardFails: blockedPosts.flatMap((b) => b.hardFails),
      reviewBlocked: blockedPosts.some((b) => b.reviewBlocked),
    });
  }

  const postMtimes = new Map<string, number>();
  const postFormats = new Map<string, unknown>();
  for (const item of pendingExportable) {
    const key = `${item.date}:${item.platform}`;
    postMtimes.set(key, (await fs.stat(resolveContentPath(item.contentPath))).mtimeMs);
    postFormats.set(key, item.doc.data.format);
  }

  const exportedPosts: ExportedWeekPost[] = [];
  const pendingWrites: Array<{ contentPath: string; updatedDoc: MarkdownDoc }> = [];
  for (const item of pendingExportable) {
    const updatedData: Record<string, unknown> = {
      ...item.doc.data,
      status: "exported",
    };
    const updatedDoc: MarkdownDoc = {
      data: updatedData,
      body: item.doc.body,
    };
    pendingWrites.push({ contentPath: item.contentPath, updatedDoc });
    const markdown = formatMarkdown(updatedDoc);
    exportedPosts.push({
      date: item.date,
      platform: item.platform,
      zipPath: item.zipPath,
      contentPath: item.contentPath,
      softWarnings: item.gate.softWarnings,
      reviewRequired: item.gate.reviewRequired,
      reviewed: item.gate.reviewed,
      markdown,
    });
  }

  const exportedDecks: ExportDeckResult[] = [];
  const skippedDecks: SkippedWeekDeck[] = [];
  const warnings: string[] = [];
  for (const date of dates) {
    for (const platform of PLATFORMS) {
      const key = `${date}:${platform}`;
      if (blockedKeys.has(key)) continue;
      try {
        const deck = await exportDeck({ date, channel: platform, week });
        if (deck.pngs.length === 0 && deck.pdf === null && deck.altText === "") continue;
        const postFormat = postFormats.get(key);
        const postMtime = postMtimes.get(key);
        if (postFormat === "text") {
          const reason = "Post format is text; existing deck is outdated and was skipped without deleting.";
          skippedDecks.push({ date, channel: platform, deckPath: deck.deckPath, rendersDir: deck.rendersDir, reason });
          warnings.push(`${date} (${platform}): ${reason}`);
          continue;
        }
        if (postMtime !== undefined) {
          const mtime = await deckMtimeMs(deck);
          if (mtime !== undefined && mtime < postMtime) {
            const reason = "Deck is older than the post file; skipped without deleting.";
            skippedDecks.push({ date, channel: platform, deckPath: deck.deckPath, rendersDir: deck.rendersDir, reason });
            warnings.push(`${date} (${platform}): ${reason}`);
            continue;
          }
        }
        exportedDecks.push(deck);
      } catch (err) {
        if (err instanceof ExportNotFoundError) continue;
        throw err;
      }
    }
  }

  const readme = buildWeekReadme({
    week,
    exportedAt: new Date().toISOString(),
    exportedPosts,
    blockedPosts,
    exportedDecks,
    skippedDecks,
  });

  const archive = new ZipArchive({ zlib: { level: 9 } });
  const chunks: Buffer[] = [];

  const zipPromise = new Promise<Buffer>((resolve, reject) => {
    archive.on("data", (chunk: Buffer) => chunks.push(chunk));
    archive.on("error", (err) => reject(err));
    archive.on("end", () => resolve(Buffer.concat(chunks)));
  });

  archive.append(readme, { name: "README.md" });

  for (const post of exportedPosts) {
    archive.append(post.markdown, { name: post.zipPath });
  }

  for (const deck of exportedDecks) {
    const baseDir = `days/${deck.date}/renders/${deck.channel}`;
    for (const relPng of deck.pngs) {
      const data = await fs.readFile(resolveContentPath(relPng));
      archive.append(data, {
        name: `${baseDir}/${path.posix.basename(relPng)}`,
      });
    }
    if (deck.pdf) {
      const data = await fs.readFile(resolveContentPath(deck.pdf));
      archive.append(data, {
        name: `${baseDir}/${path.posix.basename(deck.pdf)}`,
      });
    }
    if (deck.altText) {
      archive.append(`${deck.altText}\n`, { name: `${baseDir}/alt.txt` });
    }
  }

  const [buffer] = await Promise.all([zipPromise, archive.finalize()]);

  for (const pending of pendingWrites) {
    await writeMarkdown(pending.contentPath, pending.updatedDoc);
  }

  return {
    week,
    buffer,
    readme,
    exportedPosts,
    blockedPosts,
    exportedDecks,
    skippedDecks,
    warnings,
  };
}
