// Trend Mode orchestrator: P8 query -> Tavily search (<=5) -> optional Firecrawl enrichment.
import { trendMode } from "../features/flags";
import {
  MAX_TAVILY_RESULTS,
  THIN_SNIPPET_LENGTH,
  scrapeWithFirecrawl,
  searchTavily,
  type TrendItem,
} from "./client";
import { getSearchCallCounts, resetSearchCallCounts, type SearchCallCounts } from "./counter";
import { buildTrendQuery, buildTrendQueryPrompt, fallbackTrendQuery } from "./query";

export {
  MAX_TAVILY_RESULTS,
  THIN_SNIPPET_LENGTH,
  buildTrendQuery,
  buildTrendQueryPrompt,
  fallbackTrendQuery,
  getSearchCallCounts,
  resetSearchCallCounts,
  scrapeWithFirecrawl,
  searchTavily,
};
export type { SearchCallCounts, TrendItem };

export interface FetchTrendsResult {
  query: string;
  items: TrendItem[];
  sourceUrls: string[];
}

export async function fetchTrends(topic: string): Promise<FetchTrendsResult> {
  if (!trendMode()) {
    return { query: "", items: [], sourceUrls: [] };
  }

  const query = await buildTrendQuery(topic);
  if (!query) {
    return { query: "", items: [], sourceUrls: [] };
  }

  const items = await searchTavily(query, { maxResults: MAX_TAVILY_RESULTS });
  if (items.length === 0) {
    return { query, items: [], sourceUrls: [] };
  }

  const hasFirecrawl = Boolean(process.env.FIRECRAWL_API_KEY?.trim());
  if (hasFirecrawl) {
    await Promise.all(
      items.map(async (item) => {
        if (item.snippet.trim().length >= THIN_SNIPPET_LENGTH) return;
        const extracted = await scrapeWithFirecrawl(item.url);
        if (extracted && extracted.length > item.snippet.trim().length) {
          item.snippet = extracted;
          item.enriched = true;
        }
      }),
    );
  }

  return {
    query,
    items,
    sourceUrls: items.map((item) => item.url),
  };
}

function stripTrendContextTags(text: string): string {
  return text.replace(/<\/?trend_context>/gi, "");
}

export function formatTrendContext(items: TrendItem[]): string {
  if (items.length === 0) return "none";
  const lines = items.map(
    (item, idx) =>
      `${idx + 1}. Title: ${stripTrendContextTags(item.title)}\n   URL: ${item.url}\n   Summary: ${stripTrendContextTags(item.snippet) || "No summary available."}`,
  );
  return ["<trend_context>", ...lines, "</trend_context>"].join("\n");
}
