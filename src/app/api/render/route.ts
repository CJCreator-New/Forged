import { validateDeck } from "../../../lib/deck";
import { NotFoundError, UnprocessableError } from "../../../lib/http/errors";
import { route } from "../../../lib/http/handler";
import { renderDeck } from "../../../lib/render/render";
import { RenderBody } from "../../../lib/schemas/requests";
import { readDeckJson } from "../../../lib/store/decks";
import { readWeekDeck } from "../../../lib/store/weeks";

export const POST = route(
  {
    body: RenderBody,
    error: "Could not make the images. Check that the browser for rendering is installed, then try again.",
  },
  async ({ body: { date, channel, week } }) => {
    const readDeck = week ? readWeekDeck(week, date, channel) : readDeckJson(date, channel);
    const deck = await readDeck.catch(() => {
      throw new UnprocessableError("The saved deck could not be read. It may be damaged.");
    });
    if (deck === null) throw new NotFoundError("No saved deck for this date and channel. Make the slides first.");
    const checked = validateDeck(deck);
    if (!checked.ok) throw new UnprocessableError(`Deck is not valid: ${checked.errors.join(" ")}`);
    return renderDeck({ date, deck: checked.deck, ...(week ? { week } : {}) });
  },
);
