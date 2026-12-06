import { route } from "../../../lib/http/handler";
import { regenerateLength } from "../../../lib/pipeline/daily-actions";
import { fieldsFor } from "../../../lib/schemas/requests";

type Input = Parameters<typeof regenerateLength>[0];

export const POST = route({ body: fieldsFor<Input>(), error: "Could not regenerate post length. Check Settings and try again." }, ({ body }) => regenerateLength(body));
