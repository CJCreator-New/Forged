import { rejectIfNotLocal } from "../../../lib/local-guard";
import { assertDate } from "../../../lib/store/daily";
import { generateDeck } from "../../../lib/deck/generate";
import {
  CARDS,
  CHANNEL_SIZES,
  CORNERS,
  HEX_RE,
  PADDINGS,
  THEME_NAMES,
  type Channel,
  type Colors,
  type Styling,
  type ThemeName,
} from "../../../lib/deck";

const bad = (error: string, status = 400) => Response.json({ error }, { status });

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export async function POST(request: Request): Promise<Response> {
  const denied = rejectIfNotLocal(request);
  if (denied) return denied;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return bad("Send the deck details as JSON.");
  }
  if (!isObject(raw)) return bad("Send the deck details as JSON.");

  let date: string;
  try {
    date = assertDate(raw.date);
  } catch (err) {
    return bad(err instanceof Error ? err.message : "The date is not valid.");
  }

  const topic = typeof raw.topic === "string" ? raw.topic.trim() : "";
  const angle = typeof raw.angle === "string" ? raw.angle.trim() : "";
  if (topic === "" || topic.length > 300) return bad("Please type a topic of up to 300 characters.");
  if (angle === "" || angle.length > 300) return bad("Please type an angle title of up to 300 characters.");

  if (typeof raw.channel !== "string" || !Object.prototype.hasOwnProperty.call(CHANNEL_SIZES, raw.channel)) {
    return bad(`Channel must be one of: ${Object.keys(CHANNEL_SIZES).join(", ")}.`);
  }
  const channel = raw.channel as Channel;

  let theme: ThemeName | undefined;
  if (raw.theme !== undefined) {
    if (typeof raw.theme !== "string" || !(THEME_NAMES as readonly string[]).includes(raw.theme)) {
      return bad(`Theme must be one of: ${THEME_NAMES.join(", ")}.`);
    }
    theme = raw.theme as ThemeName;
  }

  let styling: Styling | undefined;
  if (raw.styling !== undefined) {
    const s = raw.styling;
    if (
      !isObject(s) ||
      !(CORNERS as readonly unknown[]).includes(s.corner) ||
      !(CARDS as readonly unknown[]).includes(s.card) ||
      !(PADDINGS as readonly unknown[]).includes(s.padding)
    ) {
      return bad("Styling needs a valid corner, card and padding choice.");
    }
    styling = { corner: s.corner, card: s.card, padding: s.padding } as Styling;
  }

  for (const key of ["iconsOn", "logoOn"] as const) {
    if (raw[key] !== undefined && typeof raw[key] !== "boolean") return bad("Icons and logo must be on or off.");
  }

  let colors: Partial<Colors> | undefined;
  if (raw.colors !== undefined) {
    if (!isObject(raw.colors)) return bad("Colours must be hex values like #1a2b3c.");
    colors = {};
    for (const [k, v] of Object.entries(raw.colors)) {
      if (!["bg", "text", "accent", "muted"].includes(k)) return bad(`Unknown colour "${k}".`);
      if (v === undefined || v === "") continue;
      if (typeof v !== "string" || !HEX_RE.test(v)) return bad(`Colour "${k}" must be a hex value like #1a2b3c.`);
      colors[k as keyof Colors] = v;
    }
  }

  try {
    const result = await generateDeck({
      date,
      topic,
      angle,
      channel,
      theme,
      styling,
      iconsOn: raw.iconsOn as boolean | undefined,
      logoOn: raw.logoOn as boolean | undefined,
      colors,
    });
    return Response.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (/already exists/i.test(msg)) {
      return bad("A deck for this date and channel already exists. Pick another date or channel.", 409);
    }
    console.error("[api/deck] failed");
    return bad("Could not make the slides. Check the Settings page and try again.", 500);
  }
}
