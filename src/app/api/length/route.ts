import { rejectIfNotLocal } from "../../../lib/local-guard";
import { NotFoundError, ValidationError, regenerateLength } from "../../../lib/pipeline/daily-actions";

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
    const out = await regenerateLength({
      date: body.date,
      platform: body.platform,
      length: body.length,
      pillar: body.pillar,
      topic: body.topic,
      angle: body.angle,
      scope: body.scope,
      week: body.week,
      day: body.day,
    });
    return Response.json(out);
  } catch (err) {
    if (err instanceof ValidationError) {
      return Response.json({ error: err.message }, { status: 400 });
    }
    if (err instanceof NotFoundError) {
      return Response.json({ error: err.message }, { status: 404 });
    }
    console.error("[api/length] failed:", err instanceof Error ? err.message : "unknown");
    return Response.json({ error: "Could not regenerate post length. Check Settings and try again." }, { status: 500 });
  }
}
