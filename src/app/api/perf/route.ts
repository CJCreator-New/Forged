import { performanceLoop } from "../../../lib/features/flags";
import { route } from "../../../lib/http/handler";
import { rankAngles } from "../../../lib/perf";
import { PerfUpsertBody } from "../../../lib/schemas/requests";
import { mergedLog, readLog, resetLog, upsertLogEntry } from "../../../lib/store/log";

export const GET = route({ error: "Could not read the performance log." }, async ({ request }) => {
  const shouldSync = new URL(request.url).searchParams.get("sync") === "true";
  const cfg = performanceLoop();
  const entries = shouldSync ? await mergedLog() : await readLog();

  if (!cfg.enabled) {
    const loggedCount = entries.filter((e) => typeof e.reach === "number" && Number.isFinite(e.reach)).length;
    return {
      active: false,
      loggedCount,
      threshold: cfg.min_posts,
      needed: Math.max(0, cfg.min_posts - loggedCount),
      entries,
      ranked: [],
      enabled: false,
    };
  }

  const result = rankAngles(entries, { min_posts: cfg.min_posts, min_group: cfg.min_group });
  return { ...result, entries, enabled: true };
});

export const POST = route(
  { body: PerfUpsertBody, error: "Could not update the performance log." },
  async ({ body }) => {
    const entry = await upsertLogEntry(body);
    return { ok: true, entry, entries: await readLog() };
  },
);

export const DELETE = route({ error: "Could not reset the performance log." }, async () => ({
  ok: true,
  entries: await resetLog(),
}));
