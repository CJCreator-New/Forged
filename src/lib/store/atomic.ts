import { promises as fs } from "node:fs";
import path from "node:path";

const fileLocks = new Map<string, Promise<void>>();
let tmpSeq = 0;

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

const RETRYABLE_RENAME = new Set(["EPERM", "EACCES", "EBUSY"]);
const RENAME_ATTEMPTS = 8;

async function renameWithRetry(from: string, to: string): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      await fs.rename(from, to);
      return;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException | null)?.code ?? "";
      if (attempt >= RENAME_ATTEMPTS || !RETRYABLE_RENAME.has(code)) throw err;
      await new Promise((resolve) => setTimeout(resolve, attempt * 10));
    }
  }
}

export async function writeFileAtomic(filePath: string, content: string | Uint8Array): Promise<void> {
  const resolved = path.resolve(filePath);
  await fs.mkdir(path.dirname(resolved), { recursive: true });
  tmpSeq = (tmpSeq + 1) % Number.MAX_SAFE_INTEGER;
  const tmpPath = `${resolved}.${process.pid}.${tmpSeq}.tmp`;
  try {
    if (typeof content === "string") {
      await fs.writeFile(tmpPath, content, "utf8");
    } else {
      await fs.writeFile(tmpPath, content);
    }
    await renameWithRetry(tmpPath, resolved);
  } catch (err) {
    await fs.unlink(tmpPath).catch(() => {});
    throw err;
  }
}
