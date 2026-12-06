import { route } from "../../../lib/http/handler";
import { generateVariants } from "../../../lib/pipeline/daily-actions";
import { fieldsFor } from "../../../lib/schemas/requests";

type Input = Parameters<typeof generateVariants>[0];

export const POST = route({ body: fieldsFor<Input>(), error: "Could not generate variants. Check Settings and try again." }, ({ body }) => generateVariants(body));
