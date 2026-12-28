import { exportPost } from "../../../../lib/export";
import { route } from "../../../../lib/http/handler";
import { JsonObject } from "../../../../lib/schemas/requests";

const ERROR = "Could not export the post.";

async function runPostExport(p: Record<string, unknown>): Promise<unknown> {
  const result = await exportPost({
    date: p.date,
    channel: p.channel ?? p.platform,
    week: p.week,
    scope: p.scope,
    overrideHealthClaims: p.overrideHealthClaims === true,
  });
  if (p.format !== "markdown" && p.format !== "md") return result;
  return new Response(result.markdown, {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${result.date}-${result.platform}.md"`,
    },
  });
}

export const POST = route({ body: JsonObject, error: ERROR }, ({ body }) => runPostExport(body));
