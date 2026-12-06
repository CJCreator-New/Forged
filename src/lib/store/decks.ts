import { promises as fs } from "node:fs";
import type { Deck } from "../deck";
import { withFileLock, writeFileAtomic } from "./atomic";
import { assertDate, assertPlatform } from "./daily";
import { pathExists } from "./fs-utils";
import { resolveContentPath } from "./paths";

export function deckPath(date: string, channel: string): string {
  return `daily/${assertDate(date)}/decks/${assertPlatform(channel)}-deck.json`;
}

export async function deckExists(date: string, channel: string): Promise<boolean> {
  return pathExists(resolveContentPath(deckPath(date, channel)));
}

export async function saveDeck(date: string, channel: string, deck: Deck): Promise<string> {
  const rel = deckPath(date, channel);
  const abs = resolveContentPath(rel);
  await withFileLock(abs, async () => {
    if (await pathExists(abs)) {
      throw new Error(`Target already exists, stopping without writing: content/${rel}`);
    }
    await writeFileAtomic(abs, `${JSON.stringify(deck, null, 2)}\n`);
  });
  return rel;
}

export async function readDeckJson(date: string, channel: string): Promise<unknown | null> {
  try {
    const text = await fs.readFile(resolveContentPath(deckPath(date, channel)), "utf8");
    return JSON.parse(text) as unknown;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw err;
  }
}
