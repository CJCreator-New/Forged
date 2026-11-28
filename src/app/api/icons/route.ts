import { rejectIfNotLocal } from "../../../lib/local-guard";
import { searchIcons } from "../../../lib/icons";

export async function GET(request: Request): Promise<Response> {
  const denied = rejectIfNotLocal(request);
  if (denied) return denied;
  const q = new URL(request.url).searchParams.get("q") ?? "";
  if (q.length > 60) return Response.json({ error: "The search text is too long." }, { status: 400 });
  return Response.json({ names: searchIcons(q, 40) });
}
