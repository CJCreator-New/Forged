import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../lib/pipeline/deck", () => ({
  generateDeck: vi.fn(async () => ({ skipped: false, path: "daily/2026-11-25/decks/linkedin-deck.json", deck: { slides: [] } })),
}));

import { generateDeck } from "../../../lib/pipeline/deck";
import { ConflictError } from "../../../lib/http/errors";
import { POST } from "./route";

const good = { date: "2026-11-25", topic: "ops", angle: "Weekly ops", channel: "linkedin" };
const req = (body: unknown, headers: Record<string, string> = { host: "127.0.0.1:3000" }) =>
  new Request("http://127.0.0.1:3000/api/deck", {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

beforeEach(() => vi.mocked(generateDeck).mockClear());

describe("POST /api/deck", () => {
  it("rejects non-local requests", async () => {
    expect((await POST(req(good, { host: "evil.com" }))).status).toBe(403);
    expect(generateDeck).not.toHaveBeenCalled();
  });
  it("rejects bad JSON, bad date, bad channel, bad theme, bad colour", async () => {
    expect((await POST(req("nope"))).status).toBe(400);
    expect((await POST(req({ ...good, date: "2026-13-40" }))).status).toBe(400);
    expect((await POST(req({ ...good, channel: "tiktok" }))).status).toBe(400);
    expect((await POST(req({ ...good, theme: "neon" }))).status).toBe(400);
    expect((await POST(req({ ...good, colors: { bg: "red" } }))).status).toBe(400);
    expect(generateDeck).not.toHaveBeenCalled();
  });
  it("passes a good request to the generator", async () => {
    const res = await POST(req({ ...good, theme: "dark-tech", colors: { accent: "#112233" } }));
    expect(res.status).toBe(200);
    expect(vi.mocked(generateDeck).mock.calls[0][0]).toMatchObject({ channel: "linkedin", colors: { accent: "#112233" } });
  });
  it("returns the skipped shape with 200", async () => {
    vi.mocked(generateDeck).mockResolvedValueOnce({ skipped: true, reason: "carousel_render is off" });
    const res = await POST(req(good));
    expect(res.status).toBe(200);
    expect((await res.json()).skipped).toBe(true);
  });
  it("returns 409 when the deck exists", async () => {
    vi.mocked(generateDeck).mockRejectedValueOnce(new ConflictError("Target already exists, stopping without writing: content/x"));
    const res = await POST(req(good));
    expect(res.status).toBe(409);
    expect(JSON.stringify(await res.json())).not.toContain("content/x");
  });
  it("hides error details on other failures", async () => {
    vi.mocked(generateDeck).mockRejectedValueOnce(new Error("secret-ish detail"));
    const res = await POST(req(good));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("secret-ish");
  });
  it("passes request.signal through to generateDeck", async () => {
    const ac = new AbortController();
    const res = await POST(
      new Request("http://127.0.0.1:3000/api/deck", {
        method: "POST",
        headers: { host: "127.0.0.1:3000" },
        body: JSON.stringify(good),
        signal: ac.signal,
      }),
    );
    expect(res.status).toBe(200);
    expect(vi.mocked(generateDeck).mock.calls[0][0].signal).toBeInstanceOf(AbortSignal);
  });
});
