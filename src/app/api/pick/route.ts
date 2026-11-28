import { rejectIfNotLocal } from "../../../lib/local-guard";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
  getDailyPostState,
  pickIdeaAngle,
  updateDailyPostMeta,
} from "../../../lib/pipeline/daily-actions";

async function parseJsonObject(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const parsed = await request.json();
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

function handleError(tag: string, err: unknown): Response {
  if (err instanceof ValidationError) {
    return Response.json({ error: err.message }, { status: 400 });
  }
  if (err instanceof NotFoundError) {
    return Response.json({ error: err.message }, { status: 404 });
  }
  if (err instanceof ConflictError) {
    return Response.json({ error: err.message }, { status: 409 });
  }
  console.error(`[${tag}] failed:`, err instanceof Error ? err.message : "unknown");
  return Response.json({ error: "Could not complete request." }, { status: 500 });
}

export async function GET(request: Request): Promise<Response> {
  const denied = rejectIfNotLocal(request);
  if (denied) return denied;

  const url = new URL(request.url);
  const date = url.searchParams.get("date");
  const platform = url.searchParams.get("platform");

  try {
    const out = await getDailyPostState({ date, platform });
    return Response.json(out);
  } catch (err) {
    return handleError("api/pick GET", err);
  }
}

export async function POST(request: Request): Promise<Response> {
  const denied = rejectIfNotLocal(request);
  if (denied) return denied;

  const body = await parseJsonObject(request);
  if (!body) {
    return Response.json({ error: "Send the request as a JSON object." }, { status: 400 });
  }

  try {
    const out = await pickIdeaAngle({
      date: body.date,
      slug: body.slug,
      angleTitle: body.angleTitle,
      draft: body.draft,
      platforms: body.platforms,
      voiceFile: body.voiceFile,
    });
    return Response.json(out);
  } catch (err) {
    return handleError("api/pick POST", err);
  }
}

export async function PATCH(request: Request): Promise<Response> {
  const denied = rejectIfNotLocal(request);
  if (denied) return denied;

  const body = await parseJsonObject(request);
  if (!body) {
    return Response.json({ error: "Send the request as a JSON object." }, { status: 400 });
  }

  try {
    const out = await updateDailyPostMeta({
      date: body.date,
      platform: body.platform,
      review_required: body.review_required,
      status: body.status,
      edit_rating: body.edit_rating,
      selected_variant_index: body.selected_variant_index,
    });
    return Response.json(out);
  } catch (err) {
    return handleError("api/pick PATCH", err);
  }
}
