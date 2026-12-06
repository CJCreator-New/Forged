import { promises as fs } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { readMarkdown, writeMarkdown } from "../../../../lib/store/markdown";
import { resolveContentPath } from "../../../../lib/store/paths";
import { GET, POST } from "./route";

const DATE = "2099-10-14";
const WEEK = "2099-W41";
const LOCAL = { host: "127.0.0.1:3000" };

afterEach(async () => {
  await fs.rm(resolveContentPath(`daily/${DATE}`), { recursive: true, force: true });
  await fs.rm(resolveContentPath(`weeks/${WEEK}`), { recursive: true, force: true });
});

describe("/api/export/post", () => {
  it("rejects non-local requests with 403", async () => {
    const getRes = await GET(
      new Request(`http://evil.com/api/export/post?date=${DATE}&channel=linkedin`, {
        headers: { host: "evil.com" },
      }),
    );
    expect(getRes.status).toBe(403);

    const postRes = await POST(
      new Request("http://evil.com/api/export/post", {
        method: "POST",
        headers: { host: "evil.com" },
        body: JSON.stringify({ date: DATE, channel: "linkedin" }),
      }),
    );
    expect(postRes.status).toBe(403);
  });

  it("returns 400 on invalid input and 404 when missing", async () => {
    const badRes = await POST(
      new Request("http://127.0.0.1:3000/api/export/post", {
        method: "POST",
        headers: LOCAL,
        body: JSON.stringify({ date: "not-a-date", channel: "linkedin" }),
      }),
    );
    expect(badRes.status).toBe(400);

    const missingRes = await GET(
      new Request(`http://127.0.0.1:3000/api/export/post?date=${DATE}&channel=linkedin`, {
        headers: LOCAL,
      }),
    );
    expect(missingRes.status).toBe(404);
  });

  it("returns 422 when hard lint fails or review_required is unticked", async () => {
    await writeMarkdown(`daily/${DATE}/linkedin.md`, {
      data: { id: `${DATE}-linkedin`, platform: "linkedin", status: "draft", review_required: false },
      body: "\nContains emoji 🚀 which is blocked.\n",
    });

    const lintRes = await POST(
      new Request("http://127.0.0.1:3000/api/export/post", {
        method: "POST",
        headers: LOCAL,
        body: JSON.stringify({ date: DATE, channel: "linkedin" }),
      }),
    );
    expect(lintRes.status).toBe(422);
    const lintBody = await lintRes.json();
    expect(lintBody.reasons.join(" ")).toMatch(/Hard lint failed/);

    await writeMarkdown(`daily/${DATE}/instagram.md`, {
      data: { id: `${DATE}-instagram`, platform: "instagram", status: "draft", review_required: true },
      body: "\nClean body awaiting review.\n",
    });

    const reviewRes = await GET(
      new Request(`http://127.0.0.1:3000/api/export/post?date=${DATE}&channel=instagram`, {
        headers: LOCAL,
      }),
    );
    expect(reviewRes.status).toBe(422);
    const reviewBody = await reviewRes.json();
    expect(reviewBody.reasons.join(" ")).toMatch(/Review required/);
  });

  it("exports valid daily and week posts and supports markdown download format", async () => {
    await writeMarkdown(`daily/${DATE}/linkedin.md`, {
      data: { id: `${DATE}-linkedin`, platform: "linkedin", status: "draft", review_required: false },
      body: "\nValid daily LinkedIn post.\n",
    });

    const res = await POST(
      new Request("http://127.0.0.1:3000/api/export/post", {
        method: "POST",
        headers: LOCAL,
        body: JSON.stringify({ date: DATE, channel: "linkedin" }),
      }),
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.status).toBe("exported");
    expect((await readMarkdown(`daily/${DATE}/linkedin.md`)).data.status).toBe("exported");

    await writeMarkdown(`weeks/${WEEK}/days/${DATE}/facebook.md`, {
      data: {
        id: `${DATE}-facebook`,
        platform: "facebook",
        status: "reviewed",
        review_required: true,
        reviewed: true,
      },
      body: "\nValid week Facebook post.\n",
    });

    const mdRes = await GET(
      new Request(
        `http://127.0.0.1:3000/api/export/post?date=${DATE}&channel=facebook&week=${WEEK}&format=markdown`,
        { headers: LOCAL },
      ),
    );
    expect(mdRes.status).toBe(200);
    expect(mdRes.headers.get("content-type")).toContain("text/markdown");
    const mdText = await mdRes.text();
    expect(mdText).toContain("status: exported");
    expect(mdText).toContain("Valid week Facebook post.");
  });
});
