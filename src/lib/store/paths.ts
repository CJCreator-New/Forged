import fs from "node:fs";
import path from "node:path";

// All user data lives under content/. Nothing outside it is read or written by the store.
export const CONTENT_ROOT = path.resolve(process.cwd(), "content");

// Turns a relative path (such as "ideas/2026-11-24-ai.md") into an absolute path inside content/.
// Throws if the path resolves anywhere outside content/, including via "../" or an absolute path.
export function resolveContentPath(relativePath: string): string {
  if (typeof relativePath !== "string" || relativePath.length === 0) {
    throw new Error("Path must be a non-empty string.");
  }
  if (relativePath.includes("\0")) {
    throw new Error("Path contains an invalid character.");
  }
  const absolute = path.resolve(CONTENT_ROOT, relativePath);
  const rel = path.relative(CONTENT_ROOT, absolute);
  if (rel === "" || rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error(`Path is outside content/: ${relativePath}`);
  }
  assertNoSymlinkEscape(absolute, relativePath);
  return absolute;
}

// A symlink inside content/ must not lead outside it. Checks the deepest part of the path that exists.
function assertNoSymlinkEscape(absolute: string, relativePath: string): void {
  if (!fs.existsSync(CONTENT_ROOT)) return;
  const exists = (p: string) => {
    try {
      fs.lstatSync(p); // lstat, so a dangling symlink still counts as present
      return true;
    } catch {
      return false;
    }
  };
  let probe = absolute;
  while (!exists(probe)) probe = path.dirname(probe);
  let real: string;
  try {
    real = fs.realpathSync(probe);
  } catch {
    throw new Error(`Path is outside content/: ${relativePath}`); // dangling symlink: target unknown
  }
  const rel = path.relative(fs.realpathSync(CONTENT_ROOT), real);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error(`Path is outside content/: ${relativePath}`);
  }
}
