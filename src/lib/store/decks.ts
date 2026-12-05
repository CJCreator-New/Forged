import { promises as fs } from "node:fs";
import path from "node:path";
import type { Deck } from "../deck";
import { assertDate, assertPlatform } from "./daily";
import { resolveContentPath } from "./paths";

export function deckPath(date: string, channel: string): string {
  return `daily/${assertDate(date)}/decks/${assertPlatform(channel)}-deck.json`;
}

export async function deckExists(date: string, channel: string): Promise<boolean> {
  try {
    await fs.access(resolveContentPath(deckPath(date, channel)));
    return true;
  } catch {
    return false;
  }
}

export async function saveDeck(date: string, channel: string, deck: Deck): Promise<string> {
  const rel = deckPath(date, channel);
  const abs = resolveContentPath(rel);
  await fs.mkdir(path.dirname(abs), { recursive: true });
  try {
    await fs.writeFile(abs, `${JSON.stringify(deck, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "EEXIST") {
      throw new Error(`Target already exists, stopping without writing: content/${rel}`);
    }
    throw err;
  }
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
