import { rejectIfNotLocal } from "../../../lib/local-guard";
import { ValidationError } from "../../../lib/pipeline/daily-actions";
import { generateVoiceProfile, readVoiceProfile } from "../../../lib/pipeline/voice";

export async function GET(request: Request): Promise<Response> {
  const denied = rejectIfNotLocal(request);
  if (denied) return denied;

  try {
    const out = await readVoiceProfile();
    return Response.json(out);
  } catch (err) {
    console.error("[api/voice GET] failed:", err instanceof Error ? err.message : "unknown");
    return Response.json({ error: "Could not read voice profile." }, { status: 500 });
  }
}

export async function POST(request: Request): Promise<Response> {
  const denied = rejectIfNotLocal(request);
  if (denied) return denied;

  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("bad");
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Send the request as a JSON object." }, { status: 400 });
  }

  try {
    const out = await generateVoiceProfile(body.samples);
    return Response.json(out);
  } catch (err) {
    if (err instanceof ValidationError) {
      return Response.json({ error: err.message }, { status: 400 });
    }
    console.error("[api/voice POST] failed:", err instanceof Error ? err.message : "unknown");
    return Response.json({ error: "Could not generate voice profile. Check Settings and try again." }, { status: 500 });
  }
}
