import { exportDeck, exportDeckZipBuffer } from "../../../../lib/export";
import { route } from "../../../../lib/http/handler";
import { JsonObject } from "../../../../lib/schemas/requests";

const ERROR = "Could not export the deck.";

async function runDeckExport(p: Record<string, unknown>): Promise<unknown> {
  const params = { date: p.date, channel: p.channel ?? p.platform, week: p.week, scope: p.scope };
  if (p.format !== "zip") return exportDeck(params);
  const { result, buffer } = await exportDeckZipBuffer(params);
  return new Response(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${result.date}-${result.channel}-deck.zip"`,
      "Content-Length": String(buffer.length),
    },
  });
}

export const GET = route({ query: JsonObject, error: ERROR }, ({ query }) => runDeckExport(query));

export const POST = route({ body: JsonObject, error: ERROR }, ({ body }) => runDeckExport(body));
