import { promises as fs } from "node:fs";
import path from "node:path";
import { clearConfigCache } from "../../../lib/config";
import { applyFeaturePatch } from "../../../lib/features/patch";
import { listSwitches } from "../../../lib/features/switches";
import { rejectIfNotLocal } from "../../../lib/local-guard";
import { withFileLock, writeFileAtomic } from "../../../lib/store/atomic";

// Resolved per request so tests can point it at a temp folder.
const featuresFile = () => path.resolve(process.cwd(), "config", "features.json");

export async function GET(request: Request): Promise<Response> {
  const denied = rejectIfNotLocal(request);
  if (denied) return denied;
  return Response.json(listSwitches());
}

export async function PATCH(request: Request): Promise<Response> {
  const denied = rejectIfNotLocal(request);
  if (denied) return denied;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send the changes as JSON." }, { status: 400 });
  }

  try {
    const file = featuresFile();
    const result = await withFileLock(file, async () => {
      const current = JSON.parse(await fs.readFile(file, "utf8")) as Record<string, unknown>;
      const patched = applyFeaturePatch(current, body);
      if (!patched.ok) return patched;
      await writeFileAtomic(file, `${JSON.stringify(patched.next, null, 2)}\n`);
      clearConfigCache(file);
      return patched;
    });
    if (!result.ok) return Response.json({ error: result.message }, { status: 400 });
    return Response.json({ ok: true, message: "Saved." });
  } catch {
    return Response.json({ error: "Could not save the settings file." }, { status: 500 });
  }
}
