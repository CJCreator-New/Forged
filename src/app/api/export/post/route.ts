import { rejectIfNotLocal } from "../../../../lib/local-guard";
import {
  ExportBlockedError,
  ExportNotFoundError,
  ExportValidationError,
  exportPost,
} from "../../../../lib/export";

function handleExportError(err: unknown): Response {
  if (err instanceof ExportValidationError) {
    return Response.json({ error: err.message }, { status: 400 });
  }
  if (err instanceof ExportNotFoundError) {
    return Response.json({ error: err.message }, { status: 404 });
  }
  if (err instanceof ExportBlockedError) {
    return Response.json(
      {
        error: err.message,
        reasons: err.reasons,
        hardFails: err.hardFails,
        reviewBlocked: err.reviewBlocked,
      },
      { status: 422 },
    );
  }
  console.error("[api/export/post] failed:", err instanceof Error ? err.message : "unknown");
  return Response.json({ error: "Could not export the post." }, { status: 500 });
}

async function runPostExport(params: {
  date: unknown;
  channel: unknown;
  week?: unknown;
  scope?: unknown;
  format?: unknown;
}): Promise<Response> {
  try {
    const result = await exportPost({
      date: params.date,
      channel: params.channel,
      week: params.week,
      scope: params.scope,
    });

    if (params.format === "markdown" || params.format === "md") {
      return new Response(result.markdown, {
        status: 200,
        headers: {
          "Content-Type": "text/markdown; charset=utf-8",
          "Content-Disposition": `attachment; filename="${result.date}-${result.platform}.md"`,
        },
      });
    }

    return Response.json(result);
  } catch (err) {
    return handleExportError(err);
  }
}

export async function GET(request: Request): Promise<Response> {
  const denied = rejectIfNotLocal(request);
  if (denied) return denied;

  const url = new URL(request.url);
  const sp = url.searchParams;
  return runPostExport({
    date: sp.get("date"),
    channel: sp.get("channel") ?? sp.get("platform"),
    week: sp.get("week") ?? undefined,
    scope: sp.get("scope") ?? undefined,
    format: sp.get("format") ?? undefined,
  });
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

  return runPostExport({
    date: body.date,
    channel: body.channel ?? body.platform,
    week: body.week,
    scope: body.scope,
    format: body.format,
  });
}
