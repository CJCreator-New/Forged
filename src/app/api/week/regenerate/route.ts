import { route } from "../../../../lib/http/handler";
import { regenerateWeekPost } from "../../../../lib/pipeline/week";
import { WeekRegenerateBody } from "../../../../lib/schemas/requests";

export const POST = route(
  { body: WeekRegenerateBody, error: "Could not regenerate the post. Check Settings and try again." },
  async ({ body: { week, date, channel, opts }, signal }) => ({
    ok: true,
    result: await regenerateWeekPost(week, date, channel, { ...opts, signal }),
  }),
);
