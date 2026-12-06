import { z } from "zod";
import { performanceLoop } from "../../../lib/features/flags";
import { rejectIfNotLocal } from "../../../lib/local-guard";
import { logStructured } from "../../../lib/observability";
import { rankAngles } from "../../../lib/perf";
import { PLATFORMS } from "../../../lib/store/daily";
import {
  mergedLog,
  LogInputError,
  readLog,
  resetLog,
  upsertLogEntry,
} from "../../../lib/store/log";
import { EDIT_RATINGS } from "../../../lib/store/weeks";

const UpsertBodySchema = z
  .object({
    post_id: z.string().trim().min(1).optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD.").optional(),
    platform: z.enum(PLATFORMS).optional(),
    topic: z.string().optional(),
    format: z.enum(["text", "carousel"]).optional(),
    length: z.enum(["short", "medium", "long"]).optional(),
    variant: z.number().int().min(1).max(9).optional(),
    minutes: z.number().finite().min(0).nullable().optional(),
    edit_rating: z.enum(EDIT_RATINGS).nullable().optional(),
    reach: z.number().finite().min(0).nullable().optional(),
    followers: z.number().finite().min(0).nullable().optional(),
  })
  .strict()
  .refine((v) => Boolean(v.post_id || (v.date && v.platform)), {
    message: "Provide post_id, or both date and platform.",
  });

function failed(action: string, err: unknown, fallback: string): Response {
  logStructured("perf_error", { action, error: err instanceof Error ? err.message : String(err) });
  return Response.json({ error: fallback }, { status: 500 });
}

export async function GET(request: Request): Promise<Response> {
  const denied = rejectIfNotLocal(request);
  if (denied) return denied;
  try {
    return await readPerf(request);
  } catch (err) {
    return failed("read", err, "Could not read the performance log.");
  }
}

async function readPerf(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const shouldSync = url.searchParams.get("sync") === "true";

  const cfg = performanceLoop();
  const entries = shouldSync ? await mergedLog() : await readLog();

  if (!cfg.enabled) {
    const loggedCount = entries.filter(
      (e) => typeof e.reach === "number" && Number.isFinite(e.reach),
    ).length;
    return Response.json({
      active: false,
      loggedCount,
      threshold: cfg.min_posts,
      needed: Math.max(0, cfg.min_posts - loggedCount),
      entries,
      ranked: [],
      enabled: false,
    });
  }

  const result = rankAngles(entries, {
    min_posts: cfg.min_posts,
    min_group: cfg.min_group,
  });

  return Response.json({
    ...result,
    entries,
    enabled: true,
  });
}

export async function POST(request: Request): Promise<Response> {
  const denied = rejectIfNotLocal(request);
  if (denied) return denied;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return Response.json({ error: "Send the log update as JSON." }, { status: 400 });
  }

  const parsed = UpsertBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid log entry." },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const post_id = data.post_id ?? `${data.date}-${data.platform}`;

  try {
    const entry = await upsertLogEntry({
      ...data,
      post_id,
    });
    const entries = await readLog();
    return Response.json({ ok: true, entry, entries });
  } catch (err) {
    if (err instanceof LogInputError) return Response.json({ error: err.message }, { status: 400 });
    return failed("update", err, "Could not update the performance log.");
  }
}

export async function DELETE(request: Request): Promise<Response> {
  const denied = rejectIfNotLocal(request);
  if (denied) return denied;

  try {
    const entries = await resetLog();
    return Response.json({ ok: true, entries });
  } catch (err) {
    return failed("reset", err, "Could not reset the performance log.");
  }
}
