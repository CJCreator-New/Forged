import { conflictAs } from "../../../lib/http/errors";
import { route } from "../../../lib/http/handler";
import { generateAngles } from "../../../lib/pipeline";
import { IdeasBody } from "../../../lib/schemas/requests";

function today(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export const POST = route(
  { body: IdeasBody, error: "Could not get angles. Check the Settings page and try again." },
  async ({ body: { topic } }) => {
    const date = today();
    const out = await generateAngles({ date, topic }).catch(
      conflictAs("Angles for this topic were already saved today. Try a slightly different topic."),
    );
    return {
      date,
      topic,
      path: out.path,
      angles: out.angles,
      ...(out.trendError ? { trendError: out.trendError } : {}),
    };
  },
);
