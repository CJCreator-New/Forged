import fs from "node:fs";
import path from "node:path";

export const CONTENT_ROOT = contentRoot();

export function contentRoot(): string {
  return path.resolve(process.cwd(), "content");
}

export function resolveContentPath(relativePath: string): string {
  if (typeof relativePath !== "string" || relativePath.length === 0) {
    throw new Error("Path must be a non-empty string.");
  }
  if (relativePath.includes("\0")) {
    throw new Error("Path contains an invalid character.");
  }
  const root = contentRoot();
  const absolute = path.resolve(root, relativePath);
  const rel = path.relative(root, absolute);
  if (rel === "" || rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error(`Path is outside content/: ${relativePath}`);
  }
  assertNoSymlinkEscape(root, absolute, relativePath);
  return absolute;
}

function assertNoSymlinkEscape(root: string, absolute: string, relativePath: string): void {
  if (!fs.existsSync(root)) return;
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
  const rel = path.relative(fs.realpathSync(root), real);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error(`Path is outside content/: ${relativePath}`);
  }
}
