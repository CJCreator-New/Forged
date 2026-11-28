import { rejectIfNotLocal } from "../../../lib/local-guard";
import {
  generateWeekPillar,
  generateWeekPosts,
} from "../../../lib/pipeline/week";
import { assertPlatform } from "../../../lib/store/daily";
import type { PostLength } from "../../../lib/store/posts";
import {
  EDIT_RATINGS,
  POST_STATUSES,
  assertDateInWeek,
  assertWeek,
  listWeeks,
  readPillar,
  readWeekState,
  savePillar,
  updateWeekPost,
  type EditRating,
  type PostStatus,
  type WeekBriefInput,
  type WeekPostPatch,
} from "../../../lib/store/weeks";

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isEnoent(err: unknown): boolean {
  return (err as NodeJS.ErrnoException | null)?.code === "ENOENT";
}

function parseBrief(raw: unknown): { ok: true; value: WeekBriefInput | string } | { ok: false; error: string } {
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    return trimmed
      ? { ok: true, value: trimmed }
      : { ok: false, error: "A campaign brief (string or object with goal) is required." };
  }
  if (!isObject(raw) || typeof raw.goal !== "string" || raw.goal.trim() === "") {
    return { ok: false, error: "A campaign brief (string or object with goal) is required." };
  }
  if (raw.format !== undefined && raw.format !== "text" && raw.format !== "carousel") {
    return { ok: false, error: "brief.format must be text or carousel." };
  }
  if (raw.review_required !== undefined && typeof raw.review_required !== "boolean") {
    return { ok: false, error: "brief.review_required must be a boolean." };
  }
  if (
    raw.key_points !== undefined &&
    typeof raw.key_points !== "string" &&
    (!Array.isArray(raw.key_points) || !raw.key_points.every((p) => typeof p === "string"))
  ) {
    return { ok: false, error: "brief.key_points must be a string or an array of strings." };
  }
  return { ok: true, value: raw as unknown as WeekBriefInput };
}

export async function GET(request: Request): Promise<Response> {
  const denied = rejectIfNotLocal(request);
  if (denied) return denied;

  const url = new URL(request.url);
  const weekParam = url.searchParams.get("week");

  if (!weekParam) {
    try {
      const weeks = await listWeeks();
      return Response.json({ weeks });
    } catch {
      return Response.json({ error: "Could not list weeks." }, { status: 500 });
    }
  }

  let week: string;
  try {
    week = assertWeek(weekParam);
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Invalid week." },
      { status: 400 },
    );
  }

  try {
    const state = await readWeekState(week);
    return Response.json(state);
  } catch {
    return Response.json({ error: "Could not read week data." }, { status: 500 });
  }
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
  try {
    week = assertWeek(body.week);
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Invalid week." },
      { status: 400 },
    );
  }

  const action = body.action ?? "all";
  if (action !== "all" && action !== "pillar" && action !== "posts") {
    return Response.json(
      { error: 'action must be "all", "pillar", or "posts".' },
      { status: 400 },
    );
  }

  if (body.length !== undefined && body.length !== "short" && body.length !== "medium" && body.length !== "long") {
    return Response.json({ error: "length must be short, medium, or long." }, { status: 400 });
  }
  if (body.format !== undefined && body.format !== "text" && body.format !== "carousel") {
    return Response.json({ error: "format must be text or carousel." }, { status: 400 });
  }
  if (
    body.concurrency !== undefined &&
    (typeof body.concurrency !== "number" || !Number.isInteger(body.concurrency) || body.concurrency < 1)
  ) {
    return Response.json({ error: "concurrency must be a positive integer." }, { status: 400 });
  }
  if (body.dayFormats !== undefined) {
    if (!isObject(body.dayFormats)) {
      return Response.json({ error: "dayFormats must be an object." }, { status: 400 });
    }
    for (const [d, fmt] of Object.entries(body.dayFormats)) {
      try {
        assertDateInWeek(week, d);
      } catch (err) {
        return Response.json(
          { error: err instanceof Error ? err.message : "Invalid date in dayFormats." },
          { status: 400 },
        );
      }
      if (fmt !== "text" && fmt !== "carousel") {
        return Response.json({ error: `Invalid format for ${d} in dayFormats.` }, { status: 400 });
      }
    }
  }
  if (body.dayAngles !== undefined) {
    if (!isObject(body.dayAngles)) {
      return Response.json({ error: "dayAngles must be an object." }, { status: 400 });
    }
    for (const [d, ang] of Object.entries(body.dayAngles)) {
      try {
        assertDateInWeek(week, d);
      } catch (err) {
        return Response.json(
          { error: err instanceof Error ? err.message : "Invalid date in dayAngles." },
          { status: 400 },
        );
      }
      if (typeof ang !== "string") {
        return Response.json({ error: `Angle for ${d} in dayAngles must be a string.` }, { status: 400 });
      }
    }
  }

  const postOpts = {
    ...(body.length ? { length: body.length as PostLength } : {}),
    ...(body.format ? { format: body.format as "text" | "carousel" } : {}),
    ...(typeof body.concurrency === "number" ? { concurrency: body.concurrency } : {}),
    ...(typeof body.reviewRequired === "boolean" ? { reviewRequired: body.reviewRequired } : {}),
    ...(isObject(body.dayFormats) ? { dayFormats: body.dayFormats as Record<string, "text" | "carousel"> } : {}),
    ...(isObject(body.dayAngles) ? { dayAngles: body.dayAngles as Record<string, string> } : {}),
  };

  if (action === "posts") {
    try {
      const posts = await generateWeekPosts(week, postOpts);
      return Response.json({ ok: true, action: "posts", ...posts });
    } catch (err) {
      if (isEnoent(err)) {
        return Response.json(
          { error: "Pillar draft not found for this week. Generate the pillar first." },
          { status: 404 },
        );
      }
      console.error("[api/week] posts failed:", err instanceof Error ? err.message : "unknown");
      return Response.json(
        { error: "Could not generate week posts. Check Settings and try again." },
        { status: 500 },
      );
    }
  }

  const briefParsed = parseBrief(body.brief);
  if (!briefParsed.ok) {
    return Response.json({ error: briefParsed.error }, { status: 400 });
  }
  const brief = briefParsed.value;

  try {
    const pillar = await generateWeekPillar(week, brief);
    if (action === "pillar") {
      return Response.json({ ok: true, action: "pillar", week, pillar });
    }
    const posts = await generateWeekPosts(week, postOpts);
    return Response.json({ ok: true, action: "all", week, pillar, posts });
  } catch (err) {
    console.error("[api/week] failed:", err instanceof Error ? err.message : "unknown");
    return Response.json(
      { error: "Could not generate the week plan. Check Settings and try again." },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request): Promise<Response> {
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
  try {
    week = assertWeek(body.week);
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Invalid week." },
      { status: 400 },
    );
  }

  // Branch 1: Update pillar.md
  if (body.pillar !== undefined) {
    if (typeof body.pillar !== "string" || body.pillar.trim() === "") {
      return Response.json({ error: "pillar must be a non-empty string." }, { status: 400 });
    }
    try {
      let existingData: Record<string, unknown> = {};
      try {
        existingData = (await readPillar(week)).data;
      } catch (err) {
        if (!isEnoent(err)) throw err;
      }
      const savedPath = await savePillar(week, {
        topic: typeof existingData.topic === "string" ? existingData.topic : undefined,
        angle: typeof existingData.angle === "string" ? existingData.angle : undefined,
        model: typeof existingData.model === "string" ? existingData.model : "manual",
        created: typeof existingData.created === "string" ? existingData.created : undefined,
        body: body.pillar,
      });
      return Response.json({ ok: true, path: savedPath, pillar: body.pillar.trim() });
    } catch {
      return Response.json({ error: "Could not save pillar.md." }, { status: 500 });
    }
  }

  // Branch 2: Update a post's frontmatter/body
  const channelInput = body.channel ?? body.platform;
  if (body.date !== undefined || channelInput !== undefined) {
    let date: string;
    let platform: string;
    try {
      date = assertDateInWeek(week, body.date as string);
      platform = assertPlatform(channelInput);
    } catch (err) {
      return Response.json(
        { error: err instanceof Error ? err.message : "Invalid date or channel." },
        { status: 400 },
      );
    }

    const patch: WeekPostPatch = {};
    if (body.status !== undefined) {
      if (typeof body.status !== "string" || !(POST_STATUSES as readonly string[]).includes(body.status)) {
        return Response.json(
          { error: `status must be one of: ${POST_STATUSES.join(", ")}.` },
          { status: 400 },
        );
      }
      patch.status = body.status as PostStatus;
    }
    if (body.review_required !== undefined) {
      if (typeof body.review_required !== "boolean") {
        return Response.json({ error: "review_required must be a boolean." }, { status: 400 });
      }
      patch.review_required = body.review_required;
    }
    if (body.edit_rating !== undefined) {
      if (
        body.edit_rating !== null &&
        (typeof body.edit_rating !== "string" || !(EDIT_RATINGS as readonly string[]).includes(body.edit_rating))
      ) {
        return Response.json(
          { error: `edit_rating must be one of: ${EDIT_RATINGS.join(", ")}, or null.` },
          { status: 400 },
        );
      }
      patch.edit_rating = body.edit_rating as EditRating | null;
    }
    if (body.rendered !== undefined) {
      if (typeof body.rendered !== "boolean") {
        return Response.json({ error: "rendered must be a boolean." }, { status: 400 });
      }
      patch.rendered = body.rendered;
    }
    if (body.format !== undefined) {
      if (body.format !== "text" && body.format !== "carousel") {
        return Response.json({ error: "format must be text or carousel." }, { status: 400 });
      }
      patch.format = body.format;
    }
    if (body.body !== undefined) {
      if (typeof body.body !== "string") {
        return Response.json({ error: "body must be a string." }, { status: 400 });
      }
      patch.body = body.body;
    }

    try {
      const updated = await updateWeekPost(week, date, platform, patch);
      return Response.json({ ok: true, post: updated });
    } catch (err) {
      if (isEnoent(err)) {
        return Response.json({ error: "Post not found." }, { status: 404 });
      }
      return Response.json({ error: "Could not update post." }, { status: 500 });
    }
  }

  return Response.json(
    { error: "Provide either pillar or date + channel with fields to update." },
    { status: 400 },
  );
}
