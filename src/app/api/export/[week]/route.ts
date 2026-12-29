import { exportWeekZip } from "../../../../lib/export";
import { route } from "../../../../lib/http/handler";

export const POST = route({ error: "Could not export the week archive." }, async ({ request, params }) => {
  const strict = new URL(request.url).searchParams.get("strict");
  const result = await exportWeekZip(String(params.week), { strict: strict === "1" || strict === "true" });
  const headers: Record<string, string> = {
    "Content-Type": "application/zip",
    "Content-Disposition": `attachment; filename="${result.week}.zip"`,
    "Content-Length": String(result.buffer.length),
  };
  if (result.skippedDecks.length > 0) {
    headers["X-Postline-Skipped-Decks"] = String(result.skippedDecks.length);
  }
  if (result.unreadable.length > 0) {
    headers["X-Postline-Unreadable-Files"] = String(result.unreadable.length);
  }
  if (result.changedDuringExport.length > 0) {
    headers["X-Postline-Changed-Posts"] = String(result.changedDuringExport.length);
  }
  if (result.unverifiedDecks > 0) {
    headers["X-Postline-Unverified-Decks"] = String(result.unverifiedDecks);
  }
  return new Response(new Uint8Array(result.buffer), { status: 200, headers });
});
