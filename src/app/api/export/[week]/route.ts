import { exportWeekZip } from "../../../../lib/export";
import { route } from "../../../../lib/http/handler";

export const POST = route({ error: "Could not export the week archive." }, async ({ request, params }) => {
  const strict = new URL(request.url).searchParams.get("strict");
  const result = await exportWeekZip(String(params.week), { strict: strict === "1" || strict === "true" });
  return new Response(new Uint8Array(result.buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${result.week}.zip"`,
      "Content-Length": String(result.buffer.length),
    },
  });
});
