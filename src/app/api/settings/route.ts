import { readModelsConfig } from "../../../lib/config";
import { gatewayStatus } from "../../../lib/gateway";
import { route } from "../../../lib/http/handler";
import { getSearchCallCounts } from "../../../lib/trends";

export const GET = route({ error: "Could not load workspace settings." }, () => ({
  keys: {
    ...gatewayStatus(),
    tavily: Boolean(process.env.TAVILY_API_KEY?.trim()),
    firecrawl: Boolean(process.env.FIRECRAWL_API_KEY?.trim()),
  },
  models: readModelsConfig(),
  searchCalls: getSearchCallCounts(),
  searchCallsScope: "session",
}));
