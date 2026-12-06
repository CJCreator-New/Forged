import { route } from "../../../lib/http/handler";
import { lintPostAction } from "../../../lib/pipeline/daily-actions";
import { fieldsFor } from "../../../lib/schemas/requests";

type Input = Parameters<typeof lintPostAction>[0];

export const POST = route({ body: fieldsFor<Input>(), error: "Could not lint the post." }, ({ body }) => lintPostAction(body));
