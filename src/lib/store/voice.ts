import { promises as fs } from "node:fs";
import { withFileLock } from "./atomic";
import { isEnoent } from "./fs-utils";
import { resolveContentPath } from "./paths";

export async function readVoice(voiceFile = "voice.md"): Promise<string | null> {
  const file = resolveContentPath(voiceFile);
  return withFileLock(file, async () => {
    try {
      const text = await fs.readFile(file, "utf8");
      return text.trim() === "" ? null : text;
    } catch (err) {
      if (isEnoent(err)) return null;
      throw err;
    }
  });
}
