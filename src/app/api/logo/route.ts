import { existsSync, promises as fs } from "node:fs";
import { rejectIfNotLocal } from "../../../lib/local-guard";
import { LOGO_MAX_BYTES, validateLogoFile } from "../../../lib/assets/logo";
import { logo } from "../../../lib/features/flags";
import { resolveContentPath } from "../../../lib/store/paths";

const KINDS = ["png", "svg"] as const;
// Allow a little room for the multipart wrapper around a file of the maximum size.
const BODY_LIMIT = LOGO_MAX_BYTES + 64 * 1024;
const TOO_BIG = "Logo files must be 2 MB or smaller.";

function present(): "png" | "svg" | null {
  for (const k of KINDS) {
    try {
      if (existsSync(resolveContentPath(`assets/logo.${k}`))) return k;
    } catch {
      // treat as missing
    }
  }
  return null;
}

export async function GET(request: Request): Promise<Response> {
  const denied = rejectIfNotLocal(request);
  if (denied) return denied;
  const kind = present();
  return Response.json({ present: kind !== null, kind, enabled: logo().enabled });
}

export async function POST(request: Request): Promise<Response> {
  const denied = rejectIfNotLocal(request);
  if (denied) return denied;

  const length = Number(request.headers.get("content-length"));
  if (Number.isFinite(length) && length > BODY_LIMIT) {
    return Response.json({ ok: false, message: TOO_BIG }, { status: 413 });
  }

  let file: unknown;
  try {
    file = (await request.formData()).get("file");
  } catch {
    return Response.json({ ok: false, message: "Send the logo as a file upload." }, { status: 400 });
  }
  if (!(file instanceof File)) {
    return Response.json({ ok: false, message: "Choose a PNG or SVG file first." }, { status: 400 });
  }
  if (file.size > LOGO_MAX_BYTES) {
    return Response.json({ ok: false, message: TOO_BIG }, { status: 413 });
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = validateLogoFile({ name: file.name, sizeBytes: file.size, head: bytes.subarray(0, 1024) });
  if (!check.ok) return Response.json({ ok: false, message: check.message }, { status: 400 });

  try {
    // Keep one logo only: remove the other kind, then write (replacing the same kind).
    for (const k of KINDS) {
      if (k !== check.kind) await fs.rm(resolveContentPath(`assets/logo.${k}`), { force: true });
    }
    await fs.mkdir(resolveContentPath("assets"), { recursive: true });
    await fs.writeFile(resolveContentPath(`assets/logo.${check.kind}`), bytes);
  } catch {
    return Response.json({ ok: false, message: "Could not save the logo." }, { status: 500 });
  }
  return Response.json({
    ok: true,
    message: `Logo saved as a ${check.kind.toUpperCase()} file. Any older logo was replaced.`,
  });
}
