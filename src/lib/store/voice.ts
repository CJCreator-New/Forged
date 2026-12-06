import { promises as fs } from "node:fs";
import { isEnoent } from "./fs-utils";
import { resolveContentPath } from "./paths";

export async function readVoice(voiceFile = "voice.md"): Promise<string | null> {
  try {
    const text = await fs.readFile(resolveContentPath(voiceFile), "utf8");
    return text.trim() === "" ? null : text;
  } catch (err) {
    if (isEnoent(err)) return null;
    throw err;
  }
}
