import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../lib/render/render", () => ({ renderDeck: vi.fn() }));
vi.mock("../../../lib/store/decks", () => ({ readDeckJson: vi.fn() }));
vi.mock("../../../lib/store/weeks", () => ({ readWeekDeck: vi.fn() }));
vi.mock("../../../lib/deck", () => ({ validateDeck: vi.fn() }));
vi.mock("../../../lib/store/paths", () => ({ resolveContentPath: (p: string) => `/nonexistent-temp/${p}` }));

import { renderDeck } from "../../../lib/render/render";
import { UnprocessableError } from "../../../lib/http/errors";
import { readDeckJson } from "../../../lib/store/decks";
import { readWeekDeck } from "../../../lib/store/weeks";
import { validateDeck } from "../../../lib/deck";
import { POST } from "./route";

const body = { date: "2026-11-25", channel: "linkedin" };
const req = (b: unknown, headers: Record<string, string> = { host: "127.0.0.1:3000" }) =>
  new Request("http://127.0.0.1:3000/api/render", { method: "POST", headers, body: JSON.stringify(b) });

beforeEach(() => {
  vi.mocked(renderDeck).mockReset();
  vi.mocked(readDeckJson).mockReset().mockResolvedValue({ any: "deck" });
  vi.mocked(readWeekDeck).mockReset().mockResolvedValue({ any: "week-deck" });
  vi.mocked(validateDeck).mockReset().mockReturnValue({ ok: true, deck: { any: "deck" } } as never);
});

describe("POST /api/render", () => {
  it("rejects non-local requests", async () => {
    expect((await POST(req(body, { host: "evil.com" }))).status).toBe(403);
    expect(renderDeck).not.toHaveBeenCalled();
  });
  it("rejects bad input", async () => {
    expect((await POST(req({ date: "x", channel: "linkedin" }))).status).toBe(400);
    expect((await POST(req({ date: "2026-11-25", channel: "tiktok" }))).status).toBe(400);
  });
  it("returns 404 when there is no saved deck", async () => {
    vi.mocked(readDeckJson).mockResolvedValue(null);
    expect((await POST(req(body))).status).toBe(404);
    expect(renderDeck).not.toHaveBeenCalled();
  });
  it("returns 422 for an invalid saved deck", async () => {
    vi.mocked(validateDeck).mockReturnValue({ ok: false, errors: ["Slide 1 is bad."] } as never);
    const res = await POST(req(body));
    expect(res.status).toBe(422);
    expect(renderDeck).not.toHaveBeenCalled();
  });
  it("returns the skipped result with 200", async () => {
    vi.mocked(renderDeck).mockResolvedValue({ skipped: true, reason: "carousel_render is off" });
    const res = await POST(req(body));
    expect(res.status).toBe(200);
    expect((await res.json()).skipped).toBe(true);
  });
  it("returns files on success", async () => {
    vi.mocked(renderDeck).mockResolvedValue({ skipped: false, files: ["a.png"] });
    expect((await (await POST(req(body))).json()).files).toEqual(["a.png"]);
  });
  it("returns 422 with the message for a known render refusal", async () => {
    vi.mocked(renderDeck).mockRejectedValue(new UnprocessableError("Render folder already has files: content/x. Nothing was changed."));
    expect((await POST(req(body))).status).toBe(422);
  });
  it("hides unknown render errors", async () => {
    vi.mocked(renderDeck).mockRejectedValue(new Error("C:\\secret\\path chromium crashed"));
    const res = await POST(req(body));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("secret");
  });
  it("reads and renders a week deck when week is provided", async () => {
    vi.mocked(renderDeck).mockResolvedValue({
      skipped: false,
      files: ["weeks/2026-W48/days/2026-11-25/renders/linkedin/slide-01.png"],
    });
    const res = await POST(req({ ...body, week: "2026-W48" }));
    expect(res.status).toBe(200);
    expect(readWeekDeck).toHaveBeenCalledWith("2026-W48", "2026-11-25", "linkedin");
    expect(readDeckJson).not.toHaveBeenCalled();
    expect(renderDeck).toHaveBeenCalledWith({ date: "2026-11-25", week: "2026-W48", deck: { any: "deck" } });
  });
  it("rejects an invalid week", async () => {
    const res = await POST(req({ ...body, week: "../bad" }));
    expect(res.status).toBe(400);
    expect(renderDeck).not.toHaveBeenCalled();
  });
});
