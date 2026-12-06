import { promises as fs } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { clearConfigCache } from "../../../lib/config";
import { applyFeaturePatch } from "../../../lib/features/patch";
import { listSwitches } from "../../../lib/features/switches";
import { ValidationError } from "../../../lib/http/errors";
import { route } from "../../../lib/http/handler";
import { withFileLock, writeFileAtomic } from "../../../lib/store/atomic";

const featuresFile = () => path.resolve(process.cwd(), "config", "features.json");

export const GET = route({}, () => listSwitches());

export const PATCH = route({ body: z.unknown(), error: "Could not save the settings file." }, async ({ body }) => {
  const file = featuresFile();
  const result = await withFileLock(file, async () => {
    const current = JSON.parse(await fs.readFile(file, "utf8")) as Record<string, unknown>;
    const patched = applyFeaturePatch(current, body);
    if (!patched.ok) return patched;
    await writeFileAtomic(file, `${JSON.stringify(patched.next, null, 2)}\n`);
    clearConfigCache(file);
    return patched;
  });
  if (!result.ok) throw new ValidationError(result.message);
  return { ok: true, message: "Saved." };
});
