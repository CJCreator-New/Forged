import { route } from "../../../lib/http/handler";
import { humaniseText } from "../../../lib/pipeline/daily-actions";
import { POST_TEXT_MAX, capped } from "../../../lib/schemas/requests";

type Input = Parameters<typeof humaniseText>[0];

export const POST = route({ body: capped<Input>({ text: POST_TEXT_MAX }), error: "Could not humanise the text. Check Settings and try again." }, ({ body }) => humaniseText(body));
