import fs from "node:fs";
import path from "node:path";

export const CONTENT_ROOT = path.resolve(process.cwd(), "content");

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

function assertNoSymlinkEscape(absolute: string, relativePath: string): void {
  if (!fs.existsSync(CONTENT_ROOT)) return;
  const exists = (p: string) => {
    try {
      fs.lstatSync(p);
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
    throw new Error(`Path is outside content/: ${relativePath}`);
  }
  const rel = path.relative(fs.realpathSync(CONTENT_ROOT), real);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error(`Path is outside content/: ${relativePath}`);
  }
}
