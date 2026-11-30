import {
  gatewayStatus,
  readModelsConfig,
  type ModelsRoutingMap,
  type TaskModelRoute,
} from "../../../lib/gateway";
import { rejectIfNotLocal } from "../../../lib/local-guard";
import { getSearchCallCounts } from "../../../lib/trends";

export type { ModelsRoutingMap, TaskModelRoute };

// Key presence only (true or false). Never the key values.
export async function GET(request: Request): Promise<Response> {
  const denied = rejectIfNotLocal(request);
  if (denied) return denied;

  const models = readModelsConfig();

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
