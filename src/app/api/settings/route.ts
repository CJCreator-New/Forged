import { promises as fs } from "node:fs";
import path from "node:path";
import { gatewayStatus } from "../../../lib/gateway";
import { rejectIfNotLocal } from "../../../lib/local-guard";
import { getSearchCallCounts } from "../../../lib/trends";

export interface TaskModelRoute {
  primary: string;
  fallback: string[];
}

export type ModelsRoutingMap = Record<string, TaskModelRoute>;

async function readModelsRouting(): Promise<ModelsRoutingMap> {
  try {
    const file = path.join(process.cwd(), "config", "models.json");
    const raw = await fs.readFile(file, "utf8");
    const parsed = JSON.parse(raw) as { tasks?: unknown };
    if (!parsed || typeof parsed !== "object" || !parsed.tasks || typeof parsed.tasks !== "object" || Array.isArray(parsed.tasks)) {
      return {};
    }
    const out: ModelsRoutingMap = {};
    for (const [task, cfg] of Object.entries(parsed.tasks as Record<string, unknown>)) {
      if (!cfg || typeof cfg !== "object" || Array.isArray(cfg)) continue;
      const entry = cfg as { primary?: unknown; fallback?: unknown };
      const primary = typeof entry.primary === "string" ? entry.primary : "";
      if (!primary) continue;
      const fallback = Array.isArray(entry.fallback)
        ? entry.fallback.filter((item): item is string => typeof item === "string")
        : [];
      out[task] = { primary, fallback };
    }
    return out;
  } catch {
    return {};
  }
}

// Key presence only (true or false). Never the key values.
export async function GET(request: Request): Promise<Response> {
  const denied = rejectIfNotLocal(request);
  if (denied) return denied;

  const models = await readModelsRouting();

  return Response.json({
    keys: {
      ...gatewayStatus(),
      tavily: Boolean(process.env.TAVILY_API_KEY?.trim()),
      firecrawl: Boolean(process.env.FIRECRAWL_API_KEY?.trim()),
    },
    models,
    searchCalls: getSearchCallCounts(),
  });
}
