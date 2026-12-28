import { trendMode } from "../features/flags";
import {
  MAX_TAVILY_RESULTS,
  THIN_SNIPPET_LENGTH,
  scrapeWithFirecrawl,
  searchTavily,
  searchTavilyWithStatus,
  type TrendItem,
  type TrendSearchResult,
} from "./client";
import { getSearchCallCounts, resetSearchCallCounts, type SearchCallCounts } from "./counter";
import { buildTrendQuery, buildTrendQueryPrompt, escapePromptXml, fallbackTrendQuery } from "./query";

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
  searchTavilyWithStatus,
};
export type { SearchCallCounts, TrendItem, TrendSearchResult };

export interface FetchTrendsResult {
  query: string;
  items: TrendItem[];
  sourceUrls: string[];
  error?: string;
}

export async function fetchTrends(topic: string): Promise<FetchTrendsResult> {
  if (!trendMode()) {
    return { query: "", items: [], sourceUrls: [] };
  }

  const query = await buildTrendQuery(topic);
  if (!query) {
    return { query: "", items: [], sourceUrls: [] };
  }

  const search = await searchTavilyWithStatus(query, { maxResults: MAX_TAVILY_RESULTS });
  const items = search.items;
  if (items.length === 0) {
    return { query, items: [], sourceUrls: [], ...(search.error ? { error: search.error } : {}) };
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

export function formatTrendContext(items: TrendItem[]): string {
  if (items.length === 0) return "none";
  const lines = items.map(
    (item, idx) =>
      `${idx + 1}. Title: ${escapePromptXml(item.title)}\n   URL: ${escapePromptXml(item.url)}\n   Summary: ${escapePromptXml(item.snippet) || "No summary available."}`,
  );
  return ["<trend_context>", ...lines, "</trend_context>"].join("\n");
}
