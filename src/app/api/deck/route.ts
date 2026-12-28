import { generateDeck } from "../../../lib/pipeline/deck";
import { conflictAs } from "../../../lib/http/errors";
import { route } from "../../../lib/http/handler";
import { DeckBody } from "../../../lib/schemas/requests";

export const POST = route(
  { body: DeckBody, error: "Could not make the slides. Check the Settings page and try again." },
  ({ body, signal }) =>
    generateDeck({ ...body, signal }).catch(conflictAs("A deck for this date and channel already exists. Pick another date or channel.")),
);
