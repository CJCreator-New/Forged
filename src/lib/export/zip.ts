import { promises as fs } from "node:fs";
import path from "node:path";
import { ZipArchive } from "archiver";
import matter from "gray-matter";
import { PLATFORMS, assertDate, type Platform } from "../store/daily";
import { readMarkdown, writeMarkdown, type MarkdownDoc } from "../store/markdown";
import { resolveContentPath } from "../store/paths";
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

export interface ExportWeekResult {
  week: string;
  buffer: Buffer;
  readme: string;
  exportedPosts: ExportedWeekPost[];
  blockedPosts: BlockedWeekPost[];
  exportedDecks: ExportDeckResult[];
}

export function buildWeekReadme(input: {
  week: string;
  exportedAt: string;
  exportedPosts: ExportedWeekPost[];
  blockedPosts: BlockedWeekPost[];
  exportedDecks: ExportDeckResult[];
}): string {
  const { week, exportedAt, exportedPosts, blockedPosts, exportedDecks } = input;
  const totalPosts = exportedPosts.length + blockedPosts.length;

  const lines: string[] = [
    `# Postline Week Export: ${week}`,
    "",
    `- Exported: ${exportedAt}`,
    `- Total posts found: ${totalPosts}`,
    `- Exported posts: ${exportedPosts.length}`,
    `- Blocked / skipped posts: ${blockedPosts.length}`,
    `- Carousel decks: ${exportedDecks.length}`,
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

  return lines.join("\n");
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
  const weekDirRel = `weeks/${week}`;

  try {
    const stat = await fs.stat(resolveContentPath(weekDirRel));
    if (!stat.isDirectory()) {
      throw new ExportNotFoundError(`Week ${week} not found.`);
    }
  } catch (err) {
    if (isEnoent(err)) {
      throw new ExportNotFoundError(`Week ${week} not found.`);
    }
    throw err;
  }

  const daysDirRel = `${weekDirRel}/days`;
  let dayEntries: string[] = [];
  try {
    dayEntries = await fs.readdir(resolveContentPath(daysDirRel));
  } catch (err) {
    if (!isEnoent(err)) throw err;
  }

  const dates: string[] = [];
  for (const entry of dayEntries) {
    try {
      const date = assertDate(entry);
      const st = await fs.stat(resolveContentPath(`${daysDirRel}/${date}`));
      if (st.isDirectory()) dates.push(date);
    } catch {
      // ignore non-date entries
    }
  }
  dates.sort();

  const pendingExportable: PendingPost[] = [];
  const blockedPosts: BlockedWeekPost[] = [];
  const blockedKeys = new Set<string>();

  for (const date of dates) {
    for (const platform of PLATFORMS) {
      const contentPath = `${daysDirRel}/${date}/${platform}.md`;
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

  const exportedPosts: ExportedWeekPost[] = [];
  for (const item of pendingExportable) {
    const updatedData: Record<string, unknown> = {
      ...item.doc.data,
      status: "exported",
    };
    const updatedDoc: MarkdownDoc = {
      data: updatedData,
      body: item.doc.body,
    };
    await writeMarkdown(item.contentPath, updatedDoc);
    const markdown = matter.stringify(updatedDoc.body, updatedData);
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
  for (const date of dates) {
    for (const platform of PLATFORMS) {
      if (blockedKeys.has(`${date}:${platform}`)) continue;
      try {
        const deck = await exportDeck({ date, channel: platform, week });
        if (deck.pngs.length > 0 || deck.pdf !== null || deck.altText !== "") {
          exportedDecks.push(deck);
        }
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

  return {
    week,
    buffer,
    readme,
    exportedPosts,
    blockedPosts,
    exportedDecks,
  };
}
