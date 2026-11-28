import { rejectIfNotLocal } from "../../../../lib/local-guard";
import { regenerateWeekPost } from "../../../../lib/pipeline/week";
import { assertPlatform } from "../../../../lib/store/daily";
import type { PostLength } from "../../../../lib/store/posts";
import { assertDateInWeek, assertWeek } from "../../../../lib/store/weeks";

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isEnoent(err: unknown): boolean {
  return (err as NodeJS.ErrnoException | null)?.code === "ENOENT";
}

export async function POST(request: Request): Promise<Response> {
  const denied = rejectIfNotLocal(request);
  if (denied) return denied;

  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    if (!isObject(parsed)) throw new Error("bad");
    body = parsed;
  } catch {
    return Response.json({ error: "Send the request as JSON." }, { status: 400 });
  }

  let week: string;
  let date: string;
  let channel: string;
  try {
    week = assertWeek(body.week);
    date = assertDateInWeek(week, body.date as string);
    channel = assertPlatform(body.channel ?? body.platform);
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Invalid week, date, or channel." },
      { status: 400 },
    );
  }

  if (body.length !== undefined && body.length !== "short" && body.length !== "medium" && body.length !== "long") {
    return Response.json({ error: "length must be short, medium, or long." }, { status: 400 });
  }
  if (body.feedback !== undefined && (typeof body.feedback !== "string" || body.feedback.length > 1000)) {
    return Response.json({ error: "feedback must be a string up to 1000 characters." }, { status: 400 });
  }
  if (body.format !== undefined && body.format !== "text" && body.format !== "carousel") {
    return Response.json({ error: "format must be text or carousel." }, { status: 400 });
  }
  if (body.reviewRequired !== undefined && typeof body.reviewRequired !== "boolean") {
    return Response.json({ error: "reviewRequired must be a boolean." }, { status: 400 });
  }

  try {
    const result = await regenerateWeekPost(week, date, channel, {
      ...(body.length ? { length: body.length as PostLength } : {}),
      ...(typeof body.feedback === "string" ? { feedback: body.feedback } : {}),
      ...(body.format ? { format: body.format as "text" | "carousel" } : {}),
      ...(typeof body.reviewRequired === "boolean" ? { reviewRequired: body.reviewRequired } : {}),
    });
    return Response.json({ ok: true, result });
  } catch (err) {
    if (isEnoent(err)) {
      return Response.json(
        { error: "Pillar draft not found for this week. Generate the pillar first." },
        { status: 404 },
      );
    }
    console.error("[api/week/regenerate] failed:", err instanceof Error ? err.message : "unknown");
    return Response.json(
      { error: "Could not regenerate the post. Check Settings and try again." },
      { status: 500 },
    );
  }
}
