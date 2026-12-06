import { route } from "../../../lib/http/handler";
import { getDailyPostState, pickIdeaAngle, updateDailyPostMeta } from "../../../lib/pipeline/daily-actions";
import { JsonObject, POST_TEXT_MAX, PickBody, capped } from "../../../lib/schemas/requests";

const ERROR = "Could not complete request.";

export const GET = route({ query: JsonObject, error: ERROR }, ({ query }) =>
  getDailyPostState({ date: query.date ?? null, platform: query.platform ?? null }),
);

export const POST = route({ body: PickBody, error: ERROR }, ({ body }) => pickIdeaAngle(body));

type PickPatch = Parameters<typeof updateDailyPostMeta>[0];

export const PATCH = route({ body: capped<PickPatch>({ body: POST_TEXT_MAX }), error: ERROR }, ({ body }) =>
  updateDailyPostMeta(body),
);
