import type { SwitchRow } from "../../lib/features/switches";
import type { PostLength } from "../../lib/schemas/enums";

export interface DailyFeatures {
  trendMode: boolean | null;
  humanise: boolean | null;
  length: PostLength;
}

export function dailyFeatures(rows: SwitchRow[] | null): DailyFeatures {
  if (!rows) return { trendMode: null, humanise: null, length: "medium" };
  const get = (k: string) => rows.find((r) => r.key === k)?.currentValue;
  const len = get("length");
  return {
    trendMode: get("trend_mode") === true,
    humanise: get("humanise") === true,
    length: len === "short" || len === "medium" || len === "long" ? len : "medium",
  };
}
