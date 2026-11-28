import { rejectIfNotLocal } from "../../../../lib/local-guard";
import {
  ExportNotFoundError,
  ExportValidationError,
  exportDeck,
  exportDeckZipBuffer,
} from "../../../../lib/export";

function handleDeckExportError(err: unknown): Response {
  if (err instanceof ExportValidationError) {
    return Response.json({ error: err.message }, { status: 400 });
  }
  if (err instanceof ExportNotFoundError) {
    return Response.json({ error: err.message }, { status: 404 });
  }
  console.error("[api/export/deck] failed:", err instanceof Error ? err.message : "unknown");
  return Response.json({ error: "Could not export the deck." }, { status: 500 });
}

async function runDeckExport(params: {
  date: unknown;
  channel: unknown;
  week?: unknown;
  scope?: unknown;
  format?: unknown;
}): Promise<Response> {
  try {
    if (params.format === "zip") {
      const { result, buffer } = await exportDeckZipBuffer({
        date: params.date,
        channel: params.channel,
        week: params.week,
        scope: params.scope,
      });
      return new Response(new Uint8Array(buffer), {
        status: 200,
        headers: {
          "Content-Type": "application/zip",
          "Content-Disposition": `attachment; filename="${result.date}-${result.channel}-deck.zip"`,
          "Content-Length": String(buffer.length),
        },
      });
    }

    const result = await exportDeck({
      date: params.date,
      channel: params.channel,
      week: params.week,
      scope: params.scope,
    });
    return Response.json(result);
  } catch (err) {
    return handleDeckExportError(err);
  }
}

export async function GET(request: Request): Promise<Response> {
  const denied = rejectIfNotLocal(request);
  if (denied) return denied;

  const url = new URL(request.url);
  const sp = url.searchParams;
  return runDeckExport({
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

  return runDeckExport({
    date: body.date,
    channel: body.channel ?? body.platform,
    week: body.week,
    scope: body.scope,
    format: body.format,
  });
}
