import { rejectIfNotLocal } from "../../../../lib/local-guard";
import {
  ExportBlockedError,
  ExportNotFoundError,
  ExportValidationError,
  exportWeekZip,
} from "../../../../lib/export";

export async function GET(
  request: Request,
  context: { params: Promise<{ week: string }> },
): Promise<Response> {
  const denied = rejectIfNotLocal(request);
  if (denied) return denied;

  const { week } = await context.params;
  const sp = new URL(request.url).searchParams;
  const strictParam = sp.get("strict");
  const strict = strictParam === "1" || strictParam === "true";

  try {
    const result = await exportWeekZip(week, { strict });
    return new Response(new Uint8Array(result.buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${result.week}.zip"`,
        "Content-Length": String(result.buffer.length),
      },
    });
  } catch (err) {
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
    console.error("[api/export/[week]] failed:", err instanceof Error ? err.message : "unknown");
    return Response.json({ error: "Could not export the week archive." }, { status: 500 });
  }
}
