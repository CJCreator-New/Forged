import { route } from "../../../lib/http/handler";
import { generateVoiceProfile, readVoiceProfile } from "../../../lib/pipeline/voice";
import { JsonObject } from "../../../lib/schemas/requests";

export const GET = route({ error: "Could not read voice profile." }, () => readVoiceProfile());

export const POST = route(
  { body: JsonObject, error: "Could not generate voice profile. Check Settings and try again." },
  ({ body }) => generateVoiceProfile(body.samples),
);
