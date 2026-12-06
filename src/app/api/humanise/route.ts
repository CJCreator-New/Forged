import { route } from "../../../lib/http/handler";
import { humaniseText } from "../../../lib/pipeline/daily-actions";
import { fieldsFor } from "../../../lib/schemas/requests";

type Input = Parameters<typeof humaniseText>[0];

export const POST = route({ body: fieldsFor<Input>(), error: "Could not humanise the text. Check Settings and try again." }, ({ body }) => humaniseText(body));
