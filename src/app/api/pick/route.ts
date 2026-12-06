import { route } from "../../../lib/http/handler";
import { getDailyPostState, pickIdeaAngle, updateDailyPostMeta } from "../../../lib/pipeline/daily-actions";
import { JsonObject, fieldsFor } from "../../../lib/schemas/requests";

const ERROR = "Could not complete request.";

export const GET = route({ query: JsonObject, error: ERROR }, ({ query }) =>
  getDailyPostState({ date: query.date ?? null, platform: query.platform ?? null }),
);

export const POST = route({ body: fieldsFor<Parameters<typeof pickIdeaAngle>[0]>(), error: ERROR }, ({ body }) =>
  pickIdeaAngle(body),
);

export const PATCH = route({ body: fieldsFor<Parameters<typeof updateDailyPostMeta>[0]>(), error: ERROR }, ({ body }) =>
  updateDailyPostMeta(body),
);
