import { route } from "../../../lib/http/handler";
import { regenerateLength } from "../../../lib/pipeline/daily-actions";
import { ANGLE_MAX, PILLAR_MAX, TOPIC_MAX, capped } from "../../../lib/schemas/requests";

type Input = Parameters<typeof regenerateLength>[0];

export const POST = route({ body: capped<Input>({ topic: TOPIC_MAX, angle: ANGLE_MAX, pillar: PILLAR_MAX }), error: "Could not regenerate post length. Check Settings and try again." }, ({ body }) => regenerateLength(body));
