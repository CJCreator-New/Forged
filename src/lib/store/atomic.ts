import { promises as fs } from "node:fs";
import path from "node:path";

const fileLocks = new Map<string, Promise<void>>();
let tmpSeq = 0;

/**
 * Serializes async operations targeting the same file path within this Node process.
 * Operations on different paths run concurrently.
 */
export async function withFileLock<T>(filePath: string, fn: () => Promise<T>): Promise<T> {
  const key = path.resolve(filePath);
  const prev = fileLocks.get(key) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const tail = prev.then(() => current);
  fileLocks.set(key, tail);

  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (fileLocks.get(key) === tail) {
      fileLocks.delete(key);
    }
  }
}

/**
 * Writes UTF-8 content to a sibling temporary file and atomically renames it into place.
 */
export async function writeFileAtomic(filePath: string, content: string): Promise<void> {
  const resolved = path.resolve(filePath);
  await fs.mkdir(path.dirname(resolved), { recursive: true });
  tmpSeq = (tmpSeq + 1) % Number.MAX_SAFE_INTEGER;
  const tmpPath = `${resolved}.${process.pid}.${tmpSeq}.tmp`;
  try {
    await fs.writeFile(tmpPath, content, "utf8");
    await fs.rename(tmpPath, resolved);
  } catch (err) {
    await fs.unlink(tmpPath).catch(() => {});
    throw err;
  }
}
