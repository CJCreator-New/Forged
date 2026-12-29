import { route } from "../../../lib/http/handler";
import { generateWeekPillar, generateWeekPosts, type GenerateWeekPostsResult } from "../../../lib/pipeline/week";
import { WeekPatchBody, WeekPostBody, WeekQuery } from "../../../lib/schemas/requests";
import { listWeeks, readWeekState, updatePillarBody, updateWeekPost } from "../../../lib/store/weeks";

function postFailureSummary(posts: GenerateWeekPostsResult): string {
  const shown = posts.failures.slice(0, 5).map((f) => `${f.date} ${f.platform}`);
  const extra = posts.failures.length - shown.length;
  const suffix = extra > 0 ? ` and ${extra} more` : "";
  return `Failed to generate ${posts.failed} of ${posts.total} posts (${shown.join(", ")}${suffix}).`;
}

export const GET = route({ query: WeekQuery, error: "Could not read week data." }, async ({ query }) =>
  query.week ? readWeekState(query.week) : { weeks: await listWeeks() },
);

export const POST = route(
  { body: WeekPostBody, error: "Could not generate the week plan. Check Settings and try again." },
  async ({ body, signal }) => {
    const { week, postOpts } = body;
    const weekPostOpts = { ...postOpts, signal };
    if (body.action === "posts") {
      const posts = await generateWeekPosts(week, weekPostOpts);
      if (posts.succeeded === 0 && posts.skipped === 0 && posts.failed > 0) {
        return Response.json({ ok: false, action: "posts", error: postFailureSummary(posts), ...posts }, { status: 502 });
      }
      return { ok: true, action: "posts", ...posts };
    }
    const pillarOpts = body.confirmReplace !== undefined ? { confirmReplace: body.confirmReplace, signal } : { signal };
    const pillar = await generateWeekPillar(week, body.brief, pillarOpts);
    if (body.action === "pillar") return { ok: true, action: "pillar", week, pillar };
    const posts = await generateWeekPosts(week, weekPostOpts);
    if (posts.succeeded === 0 && posts.skipped === 0 && posts.failed > 0) {
      return Response.json({ ok: false, action: "all", error: postFailureSummary(posts), week, pillar, posts }, { status: 502 });
    }
    return { ok: true, action: "all", week, pillar, posts };
  },
);

export const PATCH = route({ body: WeekPatchBody, error: "Could not update the week." }, async ({ body }) => {
  if (body.kind === "pillar") {
    return { ok: true, path: await updatePillarBody(body.week, body.pillar), pillar: body.pillar.trim() };
  }
  return { ok: true, post: await updateWeekPost(body.week, body.date, body.platform, body.patch) };
});
