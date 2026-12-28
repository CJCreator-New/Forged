import { promises as fs } from "node:fs";
import path from "node:path";
import { z } from "zod";
import {
  FEATURES_DEFAULTS_FILE,
  FEATURES_LOCAL_FILE,
  FeaturesConfigSchema,
  clearConfigCache,
  mergeFeaturesOverlay,
} from "../../../lib/config";
import { FEATURE_DEFAULTS } from "../../../lib/features/defaults";
import { applyFeaturePatch } from "../../../lib/features/patch";
import { listSwitches } from "../../../lib/features/switches";
import { UnprocessableError, ValidationError } from "../../../lib/http/errors";
import { route } from "../../../lib/http/handler";
import { withFileLock, writeFileAtomic } from "../../../lib/store/atomic";
import { isEnoent } from "../../../lib/store/fs-utils";

const featuresDefaultsFile = () => path.resolve(process.cwd(), "config", FEATURES_DEFAULTS_FILE);
const featuresLocalFile = () => path.resolve(process.cwd(), "config", FEATURES_LOCAL_FILE);

async function readJsonObject(filePath: string, label: string): Promise<Record<string, unknown> | null> {
  let raw: string;
  try {
    raw = await fs.readFile(filePath, "utf8");
  } catch (err) {
    if (isEnoent(err)) return null;
    throw err;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.replace(/^\uFEFF/, ""));
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid JSON";
    throw new UnprocessableError(`Invalid ${label}: ${message}`);
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new UnprocessableError(`Invalid ${label}: expected a JSON object.`);
  }
  return parsed as Record<string, unknown>;
}

export const GET = route({}, () => {
  try {
    return listSwitches();
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("Invalid config/")) {
      throw new UnprocessableError(err.message);
    }
    throw err;
  }
});

export const PATCH = route({ body: z.unknown(), error: "Could not save the settings file." }, async ({ body }) => {
  const defaultsFile = featuresDefaultsFile();
  const localFile = featuresLocalFile();
  const result = await withFileLock(localFile, async () => {
    const defaultsRaw = await readJsonObject(defaultsFile, `config/${FEATURES_DEFAULTS_FILE}`);
    const defaultsChecked = defaultsRaw
      ? FeaturesConfigSchema.safeParse(defaultsRaw)
      : { success: true as const, data: FEATURE_DEFAULTS };
    if (!defaultsChecked.success) {
      throw new UnprocessableError(`Invalid config/${FEATURES_DEFAULTS_FILE}: ${defaultsChecked.error.message}`);
    }

    const localRaw = await readJsonObject(localFile, `config/${FEATURES_LOCAL_FILE}`);
    const currentCandidate = localRaw
      ? mergeFeaturesOverlay(defaultsChecked.data, localRaw)
      : defaultsChecked.data;
    const currentChecked = FeaturesConfigSchema.safeParse(currentCandidate);
    if (!currentChecked.success) {
      throw new UnprocessableError(`Invalid config/${FEATURES_LOCAL_FILE}: ${currentChecked.error.message}`);
    }

    const patched = applyFeaturePatch(currentChecked.data, body);
    if (!patched.ok) return patched;
    await writeFileAtomic(localFile, `${JSON.stringify(patched.next, null, 2)}\n`);
    clearConfigCache(localFile);
    return patched;
  });
  if (!result.ok) throw new ValidationError(result.message);
  return { ok: true, message: "Saved." };
});
