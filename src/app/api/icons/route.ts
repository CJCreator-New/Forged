import { route } from "../../../lib/http/handler";
import { searchIcons } from "../../../lib/icons";
import { IconsQuery } from "../../../lib/schemas/requests";

export const GET = route({ query: IconsQuery }, ({ query }) => ({ names: searchIcons(query.q, 40) }));
