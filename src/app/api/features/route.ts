import { promises as fs } from "node:fs";
import path from "node:path";
import { clearConfigCache } from "../../../lib/config";
import { applyFeaturePatch } from "../../../lib/features/patch";
import { listSwitches } from "../../../lib/features/switches";
import { rejectIfNotLocal } from "../../../lib/local-guard";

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
    const current = JSON.parse(await fs.readFile(file, "utf8")) as Record<string, unknown>;
    const result = applyFeaturePatch(current, body);
    if (!result.ok) return Response.json({ error: result.message }, { status: 400 });
    await fs.writeFile(file, `${JSON.stringify(result.next, null, 2)}\n`, "utf8");
    clearConfigCache(file);
    return Response.json({ ok: true, message: "Saved." });
  } catch {
    return Response.json({ error: "Could not save the settings file." }, { status: 500 });
  }
}
