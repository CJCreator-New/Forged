import { promises as fs } from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { withFileLock, writeFileAtomic } from "./atomic";
import { resolveContentPath } from "./paths";

const NO_CACHE = {};

export type MarkdownDoc = { data: Record<string, unknown>; body: string };

export async function readMarkdown(relativePath: string): Promise<MarkdownDoc> {
  const file = resolveContentPath(relativePath);
  const raw = await fs.readFile(file, "utf8");
  const parsed = matter(raw, NO_CACHE);
  return { data: parsed.data, body: parsed.content };
}

export function formatMarkdown(doc: MarkdownDoc): string {
  return matter.stringify(doc.body, doc.data, NO_CACHE);
}

export async function writeMarkdown(relativePath: string, doc: MarkdownDoc): Promise<void> {
  const file = resolveContentPath(relativePath);
  const out = formatMarkdown(doc);
  await withFileLock(file, () => writeFileAtomic(file, out));
}

export async function createMarkdown(relativePath: string, doc: MarkdownDoc): Promise<void> {
  const file = resolveContentPath(relativePath);
  const out = formatMarkdown(doc);
  await withFileLock(file, async () => {
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, out, { encoding: "utf8", flag: "wx" });
  });
}

export async function updateMarkdown(
  relativePath: string,
  updater: (doc: MarkdownDoc) => MarkdownDoc | null | Promise<MarkdownDoc | null>,
): Promise<MarkdownDoc> {
  const file = resolveContentPath(relativePath);
  return withFileLock(file, async () => {
    const raw = await fs.readFile(file, "utf8");
    const parsed = matter(raw, NO_CACHE);
    const current: MarkdownDoc = { data: parsed.data, body: parsed.content };
    const next = await updater(current);
    if (next === null) {
      return current;
    }
    await writeFileAtomic(file, formatMarkdown(next));
    return next;
  });
}
