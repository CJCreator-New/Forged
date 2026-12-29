import { promises as fs } from "node:fs";
import path from "node:path";
import { ZipArchive } from "archiver";
import { PLATFORMS, type Platform } from "../store/daily";
import { parsePostFrontmatter, type UnreadableFile } from "../schemas/post";
import { DECK_HASH_FILE, deckHash, postTextHash } from "../store/decks";
import { formatMarkdown, readMarkdown, type MarkdownDoc } from "../store/markdown";
import { resolveContentPath } from "../store/paths";
import { UnreadableFileError, toUnreadable } from "../store/unreadable";
import { listWeekDays, updatePostFile, weekExists, weekPostPath } from "../store/weeks";
import { exportDeck, formatDeckAltText, type ExportDeckResult, type SlideLike } from "./deck";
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
  unreadable: UnreadableFile[];
  unverifiedDecks: number;
  changedDuringExport: string[];
  warnings: string[];
}

function buildWeekReadme(input: {
  week: string;
  exportedAt: string;
  exportedPosts: ExportedWeekPost[];
  blockedPosts: BlockedWeekPost[];
  exportedDecks: ExportDeckResult[];
  skippedDecks: SkippedWeekDeck[];
  deckWarnings: string[];
  unreadable: UnreadableFile[];
}): string {
  const { week, exportedAt, exportedPosts, blockedPosts, exportedDecks, skippedDecks, deckWarnings, unreadable } = input;
  const totalPosts = exportedPosts.length + blockedPosts.length + unreadable.length;

  const lines: string[] = [
    `# Postline Week Export: ${week}`,
    "",
    `- Exported: ${exportedAt}`,
    `- Total posts found: ${totalPosts}`,
    `- Exported posts: ${exportedPosts.length}`,
    `- Blocked / skipped posts: ${blockedPosts.length}`,
    `- Unreadable files left out: ${unreadable.length}`,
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

  if (unreadable.length > 0) {
    lines.push("## Unreadable Files", "", "These files were left out and not changed. Fix them by hand, then export again.", "");
    lines.push(...unreadable.map((f) => `- \`content/${f.path}\`: ${f.error}`), "");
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

  if (deckWarnings.length > 0) {
    lines.push("## Decks to Check", "", ...deckWarnings.map((w) => `- ${w}`), "");
  }

  return lines.join("\n");
}

async function readTextOrNull(rel: string): Promise<string | null> {
  try {
    return await fs.readFile(resolveContentPath(rel), "utf8");
  } catch (err) {
    if (isEnoent(err)) return null;
    throw err;
  }
}

const TEXT_CHANGED = "The post text changed after this deck was made; skipped without deleting. To get a new deck, set the post back to draft and regenerate it.";
const TEXT_UNKNOWN = "The app could not check whether this deck matches the post text. Look at it before you publish.";
const RENDERS_UNKNOWN = "The app could not check whether the images match the saved slides. Look at them before you publish.";

const flat = (text: string) => text.replace(/\s+/g, " ").trim();

async function checkDeck(deck: ExportDeckResult, postBody: string | undefined): Promise<{ skip?: string; warnings: string[] }> {
  const raw = deck.deckPath ? await readTextOrNull(deck.deckPath) : null;
  if (raw === null) return { warnings: postBody === undefined ? [] : [TEXT_UNKNOWN] };
  const json = JSON.parse(raw) as { post_hash?: unknown; slides?: SlideLike[] } | null;
  const warnings: string[] = [];

  if (postBody !== undefined) {
    if (typeof json?.post_hash !== "string") warnings.push(TEXT_UNKNOWN);
    else if (json.post_hash !== postTextHash(postBody)) return { skip: TEXT_CHANGED, warnings };
  }

  if (deck.pngs.length > 0 || deck.pdf || deck.altPath) {
    const stale = `The images in content/${deck.rendersDir} were made from an older version of the slides; skipped without deleting. Move that folder away, then make the images again.`;
    const renderedFrom = await readTextOrNull(`${deck.rendersDir}/${DECK_HASH_FILE}`);
    if (renderedFrom !== null) {
      if (renderedFrom.trim() !== deckHash(json)) return { skip: stale, warnings };
    } else {
      const slides = Array.isArray(json?.slides) ? json.slides : [];
      const alt = deck.altPath ? flat(deck.altText) : null;
      const missing = (s: SlideLike) => typeof s?.title === "string" && !alt?.includes(flat(s.title));
      if (alt !== null && slides.some(missing)) return { skip: stale, warnings };
      if (alt !== flat(formatDeckAltText(slides))) warnings.push(RENDERS_UNKNOWN);
    }
  }
  return { warnings };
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
  const unreadable: UnreadableFile[] = [];
  const blockedKeys = new Set<string>();

  for (const date of dates) {
    for (const platform of PLATFORMS) {
      const contentPath = weekPostPath(week, date, platform);
      let doc: MarkdownDoc;
      try {
        doc = await readMarkdown(contentPath);
        parsePostFrontmatter(doc.data, contentPath);
      } catch (err) {
        if (isEnoent(err)) continue;
        blockedKeys.add(`${date}:${platform}`);
        unreadable.push(toUnreadable(contentPath, err).file);
        continue;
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

  if (options.strict && blockedPosts.length + unreadable.length > 0) {
    const unreadableReasons = unreadable.map((f) => `content/${f.path}: ${f.error}`);
    const summary = [...blockedPosts.map((b) => `${b.date} ${b.platform}: ${b.reasons.join(" ")}`), ...unreadableReasons].join(" | ");
    throw new ExportBlockedError(`Strict week export blocked: ${summary}`, {
      reasons: [...blockedPosts.flatMap((b) => b.reasons), ...unreadableReasons],
      hardFails: blockedPosts.flatMap((b) => b.hardFails),
      reviewBlocked: blockedPosts.some((b) => b.reviewBlocked),
    });
  }

  const postBodies = new Map<string, string>();
  const postFormats = new Map<string, unknown>();
  for (const item of pendingExportable) {
    const key = `${item.date}:${item.platform}`;
    postBodies.set(key, item.doc.body);
    postFormats.set(key, item.doc.data.format);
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
  const warnings: string[] = unreadable.map((f) => `content/${f.path} was left out. ${f.error}`);
  const deckWarnings: string[] = [];
  let unverifiedDecks = 0;
  for (const date of dates) {
    for (const platform of PLATFORMS) {
      const key = `${date}:${platform}`;
      if (blockedKeys.has(key)) continue;
      try {
        const deck = await exportDeck({ date, channel: platform, week });
        if (deck.pngs.length === 0 && deck.pdf === null && deck.altText === "") continue;
        const postFormat = postFormats.get(key);
        if (postFormat === "text") {
          const reason = "Post format is text; existing deck is outdated and was skipped without deleting.";
          skippedDecks.push({ date, channel: platform, deckPath: deck.deckPath, rendersDir: deck.rendersDir, reason });
          warnings.push(`${date} (${platform}): ${reason}`);
          continue;
        }
        const check = await checkDeck(deck, postBodies.get(key));
        if (check.skip) {
          skippedDecks.push({ date, channel: platform, deckPath: deck.deckPath, rendersDir: deck.rendersDir, reason: check.skip });
          warnings.push(`${date} (${platform}): ${check.skip}`);
          continue;
        }
        if (check.warnings.length > 0) unverifiedDecks++;
        deckWarnings.push(...check.warnings.map((w) => `${date} (${platform}): ${w}`));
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
    deckWarnings,
    unreadable,
  });
  warnings.push(...deckWarnings);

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

  const changedDuringExport: string[] = [];
  for (const { contentPath, doc: exported } of pendingExportable) {
    let marked = false;
    await updatePostFile(contentPath, (doc) => {
      if (doc.body !== exported.body) return null;
      marked = true;
      return { data: { ...doc.data, status: "exported" }, body: doc.body };
    }).catch((err) => {
      if (!isEnoent(err) && !(err instanceof UnreadableFileError)) throw err;
    });
    if (!marked) {
      changedDuringExport.push(contentPath);
      warnings.push(`content/${contentPath} changed during the export. The ZIP has the earlier text, and the post was not marked as exported.`);
    }
  }

  return {
    week,
    buffer,
    readme,
    exportedPosts,
    blockedPosts,
    exportedDecks,
    skippedDecks,
    unreadable,
    unverifiedDecks,
    changedDuringExport,
    warnings,
  };
}
