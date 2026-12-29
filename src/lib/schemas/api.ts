import type { z } from "zod";
import type { GenerateDeckResult } from "../pipeline/deck";
import type { ExportDeckInput, ExportDeckResult } from "../export/deck";
import type { ExportPostInput, ExportPostResult } from "../export/post";
import type { logo } from "../features/flags";
import type { SwitchRow } from "../features/switches";
import type { gatewayStatus } from "../gateway";
import type { ModelsRoutingMap } from "./models";
import type { UnreadableFile } from "./post";
import type { RankResult } from "../perf/rank";
import type { Angle, PlatformResult } from "../pipeline";
import type {
  generateVariants,
  getDailyPostState,
  HydratedDraftResult,
  humaniseText,
  lintPostAction,
  pickIdeaAngle,
  regenerateLength,
  updateDailyPostMeta,
} from "../pipeline/daily-actions";
import type { generateVoiceProfile, readVoiceProfile } from "../pipeline/voice";
import type { GenerateWeekPillarResult, GenerateWeekPostsResult, WeekPostResult } from "../pipeline/week";
import type { RenderResult } from "../render/render";
import type { LogEntry } from "../store/log";
import type { updateWeekPost } from "../store/weeks";
import type { SearchCallCounts } from "../trends";
import type {
  DeckBody,
  DraftBody,
  IdeasBody,
  PerfUpsertBody,
  RenderBody,
  WeekPatchBody,
  WeekPostBody,
  WeekRegenerateBody,
} from "./requests";
import type { WeekState } from "./week";

type Fn = (...args: never[]) => unknown;
type In<F extends Fn> = Parameters<F>[0];
type Out<F extends Fn> = Awaited<ReturnType<F>>;

export type DraftItem = PlatformResult & { body: string };
export type PickedDraftItem = HydratedDraftResult;
export type VariantItem = Out<typeof generateVariants>["variants"][number];
export type SavedVariant = Out<typeof getDailyPostState>["variants"][number];

type Unreadable = { unreadable: UnreadableFile[] };

export type PerfResponse = Unreadable &
  (| { active: false; loggedCount: number; threshold: number; needed: number; entries: LogEntry[]; ranked: []; enabled: false }
    | (RankResult & { entries: LogEntry[]; enabled: true }));

export type SettingsResponse = {
  keys: ReturnType<typeof gatewayStatus> & { tavily: boolean; firecrawl: boolean };
  models: ModelsRoutingMap;
  searchCalls: SearchCallCounts;
  searchCallsScope: "session";
};

export type WeekPostResponse =
  | ({ ok: true; action: "posts" } & GenerateWeekPostsResult)
  | { ok: true; action: "pillar"; week: string; pillar: GenerateWeekPillarResult }
  | { ok: true; action: "all"; week: string; pillar: GenerateWeekPillarResult; posts: GenerateWeekPostsResult };

type Saved = { ok: true; message: string };

export interface Endpoints {
  "GET /api/features": { res: SwitchRow[] };
  "PATCH /api/features": { body: Record<string, unknown>; res: Saved };
  "GET /api/settings": { res: SettingsResponse };
  "GET /api/voice": { res: Out<typeof readVoiceProfile> };
  "POST /api/voice": { body: { samples: string[] }; res: Out<typeof generateVoiceProfile> };
  "POST /api/ideas": {
    body: z.input<typeof IdeasBody>;
    res: { date: string; topic: string; path: string; angles: Angle[]; trendError?: string };
  };
  "POST /api/draft": { body: z.input<typeof DraftBody>; res: { results: DraftItem[] } };
  "GET /api/pick": { query: { date: string; platform: string }; res: Out<typeof getDailyPostState> };
  "POST /api/pick": { body: In<typeof pickIdeaAngle>; res: Out<typeof pickIdeaAngle> };
  "PATCH /api/pick": { body: In<typeof updateDailyPostMeta>; res: Out<typeof updateDailyPostMeta> };
  "POST /api/lint": { body: In<typeof lintPostAction>; res: Out<typeof lintPostAction> };
  "POST /api/humanise": { body: In<typeof humaniseText>; res: Out<typeof humaniseText> };
  "POST /api/variants": { body: In<typeof generateVariants>; res: Out<typeof generateVariants> };
  "POST /api/length": { body: In<typeof regenerateLength>; res: Out<typeof regenerateLength> };
  "POST /api/export/post": { body: ExportPostInput & { format?: "markdown" | "md" }; res: ExportPostResult };
  "POST /api/export/deck": { body: ExportDeckInput & { format?: "zip" }; res: ExportDeckResult };
  "POST /api/deck": { body: z.input<typeof DeckBody>; res: GenerateDeckResult };
  "POST /api/render": { body: z.input<typeof RenderBody>; res: RenderResult };
  "GET /api/icons": { query: { q: string }; res: { names: string[] } };
  "GET /api/logo": { res: { present: boolean; kind: "png" | "svg" | null; enabled: ReturnType<typeof logo>["enabled"] } };
  "POST /api/logo": { body: FormData; res: Saved };
  "GET /api/perf": { query?: { sync?: "true" }; res: PerfResponse };
  "POST /api/perf": { body: z.input<typeof PerfUpsertBody>; res: { ok: true; entry: LogEntry; entries: LogEntry[] } & Unreadable };
  "DELETE /api/perf": { res: { ok: true; entries: LogEntry[] } & Unreadable };
  "GET /api/week": { query?: { week?: string }; res: WeekState | { weeks: string[] } };
  "POST /api/week": { body: z.input<typeof WeekPostBody>; res: WeekPostResponse };
  "PATCH /api/week": {
    body: z.input<typeof WeekPatchBody>;
    res: { ok: true; path: string; pillar: string } | { ok: true; post: Out<typeof updateWeekPost> };
  };
  "POST /api/week/regenerate": { body: z.input<typeof WeekRegenerateBody>; res: { ok: true; result: WeekPostResult } };
}

export type ApiKey = keyof Endpoints;
export type BodyOf<K extends ApiKey> = Endpoints[K] extends { body: infer B } ? B : never;
export type QueryOf<K extends ApiKey> = Endpoints[K] extends { query?: infer Q } ? (unknown extends Q ? never : NonNullable<Q>) : never;
export type ResponseOf<K extends ApiKey> = Endpoints[K]["res"];
export type ApiError = { error: string; reasons?: string[] };
