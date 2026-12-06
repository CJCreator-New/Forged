import { route } from "../../../lib/http/handler";
import { generateWeekPillar, generateWeekPosts } from "../../../lib/pipeline/week";
import { WeekPatchBody, WeekPostBody, WeekQuery } from "../../../lib/schemas/requests";
import { listWeeks, readWeekState, updatePillarBody, updateWeekPost } from "../../../lib/store/weeks";

export const GET = route({ query: WeekQuery, error: "Could not read week data." }, async ({ query }) =>
  query.week ? readWeekState(query.week) : { weeks: await listWeeks() },
);

export const POST = route(
  { body: WeekPostBody, error: "Could not generate the week plan. Check Settings and try again." },
  async ({ body }) => {
    const { week, postOpts } = body;
    if (body.action === "posts") return { ok: true, action: "posts", ...(await generateWeekPosts(week, postOpts)) };
    const pillar = await generateWeekPillar(week, body.brief);
    if (body.action === "pillar") return { ok: true, action: "pillar", week, pillar };
    return { ok: true, action: "all", week, pillar, posts: await generateWeekPosts(week, postOpts) };
  },
);

export const PATCH = route({ body: WeekPatchBody, error: "Could not update the week." }, async ({ body }) => {
  if (body.kind === "pillar") {
    return { ok: true, path: await updatePillarBody(body.week, body.pillar), pillar: body.pillar.trim() };
  }
  return { ok: true, post: await updateWeekPost(body.week, body.date, body.platform, body.patch) };
});
