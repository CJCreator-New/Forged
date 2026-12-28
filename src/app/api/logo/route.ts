import { existsSync, promises as fs } from "node:fs";
import { LOGO_MAX_BYTES, validateLogoFile } from "../../../lib/assets/logo";
import { logo } from "../../../lib/features/flags";
import { ValidationError } from "../../../lib/http/errors";
import { route } from "../../../lib/http/handler";
import { writeFileAtomic } from "../../../lib/store/atomic";
import { resolveContentPath } from "../../../lib/store/paths";

const KINDS = ["png", "svg"] as const;
const BODY_LIMIT = LOGO_MAX_BYTES + 64 * 1024;
const tooBig = () => Response.json({ error: "Logo files must be 2 MB or smaller." }, { status: 413 });

function present(): "png" | "svg" | null {
  for (const k of KINDS) {
    try {
      if (existsSync(resolveContentPath(`assets/logo.${k}`))) return k;
    } catch {
    }
  }
  return null;
}

export const GET = route({}, () => {
  const kind = present();
  return { present: kind !== null, kind, enabled: logo().enabled };
});

async function readCapped(request: Request): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > BODY_LIMIT) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

export const POST = route({ error: "Could not save the logo." }, async ({ request }) => {
  const length = Number(request.headers.get("content-length"));
  if (Number.isFinite(length) && length > BODY_LIMIT) return tooBig();

  const raw = await readCapped(request);
  if (raw === null) return tooBig();
  const contentType = request.headers.get("content-type") ?? "";
  const file = await new Response(raw, { headers: { "content-type": contentType } }).formData().then(
    (form) => form.get("file"),
    () => {
      throw new ValidationError("Send the logo as a file upload.");
    },
  );
  if (!(file instanceof File)) throw new ValidationError("Choose a PNG or SVG file first.");
  if (file.size > LOGO_MAX_BYTES) return tooBig();

  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = validateLogoFile({ name: file.name, sizeBytes: file.size, head: bytes });
  if (!check.ok) throw new ValidationError(check.message);

  const target = resolveContentPath(`assets/logo.${check.kind}`);
  await writeFileAtomic(target, bytes);
  for (const k of KINDS) {
    if (k !== check.kind) await fs.rm(resolveContentPath(`assets/logo.${k}`), { force: true });
  }
  return {
    ok: true,
    message: `Logo saved as a ${check.kind.toUpperCase()} file. Any older logo was replaced.`,
  };
});
