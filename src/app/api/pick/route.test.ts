import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConflictError, NotFoundError, ValidationError } from "../../../lib/pipeline/daily-actions";

vi.mock("../../../lib/pipeline/daily-actions", async () => {
  const actual = await vi.importActual<typeof import("../../../lib/pipeline/daily-actions")>(
    "../../../lib/pipeline/daily-actions",
  );
  return {
    ...actual,
    pickIdeaAngle: vi.fn(),
    getDailyPostState: vi.fn(),
    updateDailyPostMeta: vi.fn(),
  };
});

import { getDailyPostState, pickIdeaAngle, updateDailyPostMeta } from "../../../lib/pipeline/daily-actions";
import { GET, PATCH, POST } from "./route";

const mPick = vi.mocked(pickIdeaAngle);
const mGet = vi.mocked(getDailyPostState);
const mPatch = vi.mocked(updateDailyPostMeta);

const localHeaders = { host: "127.0.0.1:3000" };
const evilHeaders = { host: "evil.com" };

beforeEach(() => {
  mPick.mockReset();
  mGet.mockReset();
  mPatch.mockReset();
});

describe("/api/pick", () => {
  it("rejects non-local requests on GET, POST, PATCH", async () => {
    expect((await GET(new Request("http://127.0.0.1:3000/api/pick?date=2099-05-10&platform=linkedin", { headers: evilHeaders }))).status).toBe(403);
    expect((await POST(new Request("http://127.0.0.1:3000/api/pick", { method: "POST", headers: evilHeaders, body: "{}" }))).status).toBe(403);
    expect((await PATCH(new Request("http://127.0.0.1:3000/api/pick", { method: "PATCH", headers: evilHeaders, body: "{}" }))).status).toBe(403);
    expect(mGet).not.toHaveBeenCalled();
    expect(mPick).not.toHaveBeenCalled();
    expect(mPatch).not.toHaveBeenCalled();
  });

  it("POST returns 200 on success and maps 400 / 404 / 409 / 500 cleanly", async () => {
    mPick.mockResolvedValueOnce({ ok: true, path: "ideas/2099-05-10-ai.md", picked: "Angle A", format: "carousel" });
    const okRes = await POST(
      new Request("http://127.0.0.1:3000/api/pick", {
        method: "POST",
        headers: localHeaders,
        body: JSON.stringify({ date: "2099-05-10", slug: "ai", angleTitle: "Angle A", draft: true }),
      }),
    );
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toEqual({ ok: true, path: "ideas/2099-05-10-ai.md", picked: "Angle A", format: "carousel" });

    mPick.mockRejectedValueOnce(new ValidationError("Bad slug."));
    expect((await POST(new Request("http://127.0.0.1:3000/api/pick", { method: "POST", headers: localHeaders, body: "{}" }))).status).toBe(400);

    mPick.mockRejectedValueOnce(new NotFoundError("Ideas file not found."));
    expect((await POST(new Request("http://127.0.0.1:3000/api/pick", { method: "POST", headers: localHeaders, body: "{}" }))).status).toBe(404);

    mPick.mockRejectedValueOnce(new ConflictError("Already exists."));
    expect((await POST(new Request("http://127.0.0.1:3000/api/pick", { method: "POST", headers: localHeaders, body: "{}" }))).status).toBe(409);

    mPick.mockRejectedValueOnce(new Error("C:\\secret\\path"));
    const errRes = await POST(new Request("http://127.0.0.1:3000/api/pick", { method: "POST", headers: localHeaders, body: "{}" }));
    expect(errRes.status).toBe(500);
    expect(JSON.stringify(await errRes.json())).not.toContain("secret");
  });

  it("POST ignores a client voiceFile", async () => {
    mPick.mockResolvedValueOnce({ ok: true, path: "ideas/2099-05-10-ai.md", picked: "Angle A", format: "text" });
    const res = await POST(
      new Request("http://127.0.0.1:3000/api/pick", {
        method: "POST",
        headers: localHeaders,
        body: JSON.stringify({ date: "2099-05-10", slug: "ai", angleTitle: "Angle A", draft: true, voiceFile: "../outside.md" }),
      }),
    );
    expect(res.status).toBe(200);
    expect(mPick).toHaveBeenCalledWith({ date: "2099-05-10", slug: "ai", angleTitle: "Angle A", draft: true });
  });

  it("GET loads persisted state or returns 404 when missing", async () => {
    mGet.mockResolvedValueOnce({
      ok: true,
      path: "daily/2099-05-10/linkedin.md",
      data: { review_required: true },
      body: "Post body",
      rawBody: "Raw body",
      variants: [],
      original: "Post body",
    });
    const res = await GET(new Request("http://127.0.0.1:3000/api/pick?date=2099-05-10&platform=linkedin", { headers: localHeaders }));
    expect(res.status).toBe(200);
    expect((await res.json()).body).toBe("Post body");

    mGet.mockRejectedValueOnce(new NotFoundError("Post not found."));
    expect((await GET(new Request("http://127.0.0.1:3000/api/pick?date=2099-05-10&platform=linkedin", { headers: localHeaders }))).status).toBe(404);
  });

  it("PATCH updates post metadata and rejects invalid JSON", async () => {
    expect((await PATCH(new Request("http://127.0.0.1:3000/api/pick", { method: "PATCH", headers: localHeaders, body: "bad" }))).status).toBe(400);

    mPatch.mockResolvedValueOnce({
      ok: true,
      path: "daily/2099-05-10/linkedin.md",
      data: { edit_rating: 5, review_required: true },
      body: "Updated body",
    });
    const res = await PATCH(
      new Request("http://127.0.0.1:3000/api/pick", {
        method: "PATCH",
        headers: localHeaders,
        body: JSON.stringify({ date: "2099-05-10", platform: "linkedin", edit_rating: 5, review_required: true }),
      }),
    );
    expect(res.status).toBe(200);
    expect((await res.json()).data.edit_rating).toBe(5);
  });
});
