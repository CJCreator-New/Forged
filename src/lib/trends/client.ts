// Tavily search client + optional Firecrawl page-scrape helper.
// Guarded by trendMode(). Never logs or returns API key values.
import { trendMode } from "../features/flags";
import { recordFirecrawlCall, recordTavilyCall } from "./counter";

export const TAVILY_SEARCH_URL = "https://api.tavily.com/search";
export const FIRECRAWL_SCRAPE_URL = "https://api.firecrawl.dev/v1/scrape";
export const MAX_TAVILY_RESULTS = 5;
export const THIN_SNIPPET_LENGTH = 120;
export const MAX_SNIPPET_LENGTH = 500;
const DEFAULT_TIMEOUT_MS = 15_000;

export interface TrendItem {
  title: string;
  url: string;
  snippet: string;
  enriched: boolean;
}

interface TavilyResultRaw {
  title?: unknown;
  url?: unknown;
  content?: unknown;
}

interface TavilyResponseRaw {
  results?: unknown;
}

interface FirecrawlResponseRaw {
  success?: unknown;
  data?: {
    markdown?: unknown;
    metadata?: {
      title?: unknown;
      description?: unknown;
    };
  };
}

function isHttpUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function cleanSnippet(text: unknown, maxLen = MAX_SNIPPET_LENGTH): string {
  if (typeof text !== "string") return "";
  const collapsed = text.replace(/\s+/g, " ").trim();
  if (collapsed.length <= maxLen) return collapsed;
  return collapsed.slice(0, maxLen).trimEnd();
}

/**
 * Searches Tavily for recent articles matching `query` (capped at 5 results).
 * Returns [] with zero network calls when trend_mode is false or TAVILY_API_KEY is unset.
 */
export async function searchTavily(
  query: string,
  opts: { maxResults?: number; timeoutMs?: number } = {},
): Promise<TrendItem[]> {
  if (!trendMode()) return [];
  const q = query.trim();
  if (!q) return [];
  const apiKey = process.env.TAVILY_API_KEY?.trim();
  if (!apiKey) return [];

  const rawMax =
    typeof opts.maxResults === "number" && Number.isFinite(opts.maxResults)
      ? Math.floor(opts.maxResults)
      : MAX_TAVILY_RESULTS;
  const maxResults = Math.min(Math.max(1, rawMax), MAX_TAVILY_RESULTS);
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  recordTavilyCall();

  let res: Response;
  try {
    res = await fetch(TAVILY_SEARCH_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: apiKey,
        query: q,
        max_results: maxResults,
        search_depth: "basic",
        include_answer: false,
      }),
      signal: controller.signal,
    });
  } catch {
    console.warn("[trends] provider=tavily status=network_error");
    return [];
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    console.warn(`[trends] provider=tavily status=http_${res.status}`);
    return [];
  }

  let data: TavilyResponseRaw;
  try {
    data = (await res.json()) as TavilyResponseRaw;
  } catch {
    console.warn("[trends] provider=tavily status=invalid_json");
    return [];
  }

  if (!Array.isArray(data.results)) return [];

  const items: TrendItem[] = [];
  const seenUrls = new Set<string>();
  for (const raw of data.results) {
    if (items.length >= maxResults) break;
    if (!raw || typeof raw !== "object") continue;
    const entry = raw as TavilyResultRaw;
    if (!isHttpUrl(entry.url)) continue;
    const url = entry.url.trim();
    if (seenUrls.has(url)) continue;
    seenUrls.add(url);
    const title = cleanSnippet(entry.title, 160) || url;
    const snippet = cleanSnippet(entry.content);
    items.push({ title, url, snippet, enriched: false });
  }

  console.log(`[trends] provider=tavily status=ok results=${items.length}`);
  return items;
}

/**
 * Optional Firecrawl scrape helper for thin snippets.
 * Returns null with zero network calls when trend_mode is false or FIRECRAWL_API_KEY is unset.
 */
export async function scrapeWithFirecrawl(
  url: string,
  opts: { timeoutMs?: number } = {},
): Promise<string | null> {
  if (!trendMode()) return null;
  if (!isHttpUrl(url)) return null;
  const apiKey = process.env.FIRECRAWL_API_KEY?.trim();
  if (!apiKey) return null;

  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  recordFirecrawlCall();

  let res: Response;
  try {
    res = await fetch(FIRECRAWL_SCRAPE_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        url: url.trim(),
        formats: ["markdown"],
      }),
      signal: controller.signal,
    });
  } catch {
    console.warn("[trends] provider=firecrawl status=network_error");
    return null;
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    console.warn(`[trends] provider=firecrawl status=http_${res.status}`);
    return null;
  }

  let data: FirecrawlResponseRaw;
  try {
    data = (await res.json()) as FirecrawlResponseRaw;
  } catch {
    console.warn("[trends] provider=firecrawl status=invalid_json");
    return null;
  }

  if (data?.success === false) return null;

  const markdown = data?.data?.markdown;
  const description = data?.data?.metadata?.description;
  const excerpt = cleanSnippet(typeof markdown === "string" && markdown.trim() ? markdown : description);
  if (!excerpt) return null;

  console.log("[trends] provider=firecrawl status=ok");
  return excerpt;
}
