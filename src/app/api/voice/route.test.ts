import { beforeEach, describe, expect, it, vi } from "vitest";
import { ValidationError } from "../../../lib/pipeline/daily-actions";

vi.mock("../../../lib/pipeline/voice", () => ({
  readVoiceProfile: vi.fn(),
  generateVoiceProfile: vi.fn(),
}));

import { generateVoiceProfile, readVoiceProfile } from "../../../lib/pipeline/voice";
import { GET, POST } from "./route";

const mRead = vi.mocked(readVoiceProfile);
const mGen = vi.mocked(generateVoiceProfile);

const localHeaders = { host: "127.0.0.1:3000" };
const evilHeaders = { host: "evil.com" };

beforeEach(() => {
  mRead.mockReset();
  mGen.mockReset();
});

describe("/api/voice", () => {
  it("rejects non-local requests on GET and POST", async () => {
    expect((await GET(new Request("http://127.0.0.1:3000/api/voice", { headers: evilHeaders }))).status).toBe(403);
    expect((await POST(new Request("http://127.0.0.1:3000/api/voice", { method: "POST", headers: evilHeaders, body: "{}" }))).status).toBe(403);
    expect(mRead).not.toHaveBeenCalled();
    expect(mGen).not.toHaveBeenCalled();
  });

  it("GET returns exists/content without touching disk", async () => {
    mRead.mockResolvedValueOnce({ exists: true, content: "# Voice\n" });
    const res = await GET(new Request("http://127.0.0.1:3000/api/voice", { headers: localHeaders }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ exists: true, content: "# Voice\n" });
  });

  it("POST rejects bad JSON and invalid samples, returns 200 on valid samples", async () => {
    expect((await POST(new Request("http://127.0.0.1:3000/api/voice", { method: "POST", headers: localHeaders, body: "bad" }))).status).toBe(400);

    mGen.mockRejectedValueOnce(new ValidationError("Provide between 3 and 5 writing samples."));
    expect(
      (await POST(new Request("http://127.0.0.1:3000/api/voice", { method: "POST", headers: localHeaders, body: JSON.stringify({ samples: ["one"] }) }))).status,
    ).toBe(400);

    mGen.mockResolvedValueOnce({ ok: true, path: "voice.md", content: "# Voice\n## Tone\n- Direct\n" });
    const okRes = await POST(
      new Request("http://127.0.0.1:3000/api/voice", {
        method: "POST",
        headers: localHeaders,
        body: JSON.stringify({ samples: ["Sample 1", "Sample 2", "Sample 3"] }),
      }),
    );
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toEqual({ ok: true, path: "voice.md", content: "# Voice\n## Tone\n- Direct\n" });
  });

  it("POST hides internal error details", async () => {
    mGen.mockRejectedValueOnce(new Error("secret-voice-err"));
    const res = await POST(
      new Request("http://127.0.0.1:3000/api/voice", {
        method: "POST",
        headers: localHeaders,
        body: JSON.stringify({ samples: ["a", "b", "c"] }),
      }),
    );
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("secret-voice-err");
  });
});
