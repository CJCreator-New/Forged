import { existsSync } from "node:fs";
import { validateDeck } from "../../../lib/deck";
import { NotFoundError, UnprocessableError } from "../../../lib/http/errors";
import { route } from "../../../lib/http/handler";
import { renderDeck } from "../../../lib/render/render";
import { RenderBody } from "../../../lib/schemas/requests";
import { readDeckJson } from "../../../lib/store/decks";
import { resolveContentPath } from "../../../lib/store/paths";

function findLogo(): string | undefined {
  for (const rel of ["assets/logo.png", "assets/logo.svg"]) {
    try {
      if (existsSync(resolveContentPath(rel))) return rel;
    } catch {
    }
  }
  return undefined;
}

export const POST = route(
  {
    body: RenderBody,
    error: "Could not make the images. Check that the browser for rendering is installed, then try again.",
  },
  async ({ body: { date, channel } }) => {
    const deck = await readDeckJson(date, channel).catch(() => {
      throw new UnprocessableError("The saved deck could not be read. It may be damaged.");
    });
    if (deck === null) throw new NotFoundError("No saved deck for this date and channel. Make the slides first.");
    const checked = validateDeck(deck);
    if (!checked.ok) throw new UnprocessableError(`Deck is not valid: ${checked.errors.join(" ")}`);
    return renderDeck({ date, deck: checked.deck, logoPath: findLogo() });
  },
);
