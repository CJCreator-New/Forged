import { conflictAs } from "../../../lib/http/errors";
import { route } from "../../../lib/http/handler";
import { draftDaily } from "../../../lib/pipeline";
import { DraftBody } from "../../../lib/schemas/requests";
import { readPost } from "../../../lib/store/posts";

export const POST = route(
  { body: DraftBody, error: "Could not write the drafts. Check the Settings page and try again." },
  async ({ body, signal }) => {
    const out = await draftDaily({ ...body, signal }).catch(conflictAs("Drafts for this date already exist. Nothing was overwritten."));
    const results = await Promise.all(
      out.results.map(async (r) => {
        if (r.path === "") return { ...r, body: "" };
        const post = await readPost(body.date, r.platform).catch(() => null);
        return { ...r, body: post?.body.trim() ?? "" };
      }),
    );
    return { results };
  },
);
