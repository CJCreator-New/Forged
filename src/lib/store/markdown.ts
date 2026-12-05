import { promises as fs } from "node:fs";
import matter from "gray-matter";
import { withFileLock, writeFileAtomic } from "./atomic";
import { resolveContentPath } from "./paths";

// gray-matter caches parses in a plain object keyed by file content when no options are passed.
// That cache returns shared `data` objects and crashes on bodies like "valueOf" or "__proto__".
// Passing an options object skips the cache.
const NO_CACHE = {};

export type MarkdownDoc = { data: Record<string, unknown>; body: string };

// Reads a markdown file under content/ and splits its YAML frontmatter from the body.
export async function readMarkdown(relativePath: string): Promise<MarkdownDoc> {
  const file = resolveContentPath(relativePath);
  const raw = await fs.readFile(file, "utf8");
  const parsed = matter(raw, NO_CACHE);
  return { data: parsed.data, body: parsed.content };
}

// Writes a markdown file under content/ with YAML frontmatter atomically under a per-path lock.
export async function writeMarkdown(relativePath: string, doc: MarkdownDoc): Promise<void> {
  const file = resolveContentPath(relativePath);
  const out = matter.stringify(doc.body, doc.data, NO_CACHE);
  await withFileLock(file, () => writeFileAtomic(file, out));
}
