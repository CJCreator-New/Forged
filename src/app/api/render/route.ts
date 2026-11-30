import { existsSync } from "node:fs";
import { rejectIfNotLocal } from "../../../lib/local-guard";
import { assertDate, assertPlatform } from "../../../lib/store/daily";
import { validateDeck } from "../../../lib/deck";
import { renderDeck } from "../../../lib/render/render";
import { readDeckJson } from "../../../lib/store/decks";
import { resolveContentPath } from "../../../lib/store/paths";
import { withApiObservability } from "../../../lib/observability";

const bad = (error: string, status: number) => Response.json({ error }, { status });

// Messages thrown by renderDeck that are safe and useful to show as they are.
const SAFE_RENDER_MESSAGE = /^(Deck is not valid|Date must|Channel "|Render folder already|Slide \d+ contains)/;

function findLogo(): string | undefined {
  for (const rel of ["assets/logo.png", "assets/logo.svg"]) {
    try {
      if (existsSync(resolveContentPath(rel))) return rel;
    } catch {
      // ignore and try the next one
    }
  }
  return undefined;
}

export async function POST(request: Request): Promise<Response> {
  return withApiObservability("/api/render", request, async () => {
  const denied = rejectIfNotLocal(request);
  if (denied) return denied;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return bad("Send the date and channel as JSON.", 400);
  }
  const body = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;

  let date: string;
  let channel: string;
  try {
    date = assertDate(body.date);
    channel = assertPlatform(body.channel);
  } catch (err) {
    return bad(err instanceof Error ? err.message : "The date or channel is not valid.", 400);
  }

  let deck: unknown;
  try {
    deck = await readDeckJson(date, channel);
  } catch {
    return bad("The saved deck could not be read. It may be damaged.", 422);
  }
  if (deck === null) return bad("No saved deck for this date and channel. Make the slides first.", 404);

  const checked = validateDeck(deck);
  if (!checked.ok) return bad(`Deck is not valid: ${checked.errors.join(" ")}`, 422);

  try {
    const result = await renderDeck({ date, deck: checked.deck, logoPath: findLogo() });
    return Response.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (SAFE_RENDER_MESSAGE.test(msg)) return bad(msg, 422);
    console.error("[api/render] failed");
    return bad("Could not make the images. Check that the browser for rendering is installed, then try again.", 500);
  }
  });
}
