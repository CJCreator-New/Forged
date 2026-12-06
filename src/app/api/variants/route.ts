import { route } from "../../../lib/http/handler";
import { generateVariants } from "../../../lib/pipeline/daily-actions";
import { ANGLE_MAX, POST_TEXT_MAX, TOPIC_MAX, capped } from "../../../lib/schemas/requests";

type Input = Parameters<typeof generateVariants>[0];

export const POST = route({ body: capped<Input>({ body: POST_TEXT_MAX, topic: TOPIC_MAX, angle: ANGLE_MAX }), error: "Could not generate variants. Check Settings and try again." }, ({ body }) => generateVariants(body));
