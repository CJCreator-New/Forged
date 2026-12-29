import { trendMode } from "../features/flags";
import { recordFirecrawlCall, recordTavilyCall } from "./counter";

const TAVILY_SEARCH_URL = "https://api.tavily.com/search";
const FIRECRAWL_SCRAPE_URL = "https://api.firecrawl.dev/v1/scrape";
export const MAX_TAVILY_RESULTS = 5;
export const THIN_SNIPPET_LENGTH = 120;
const MAX_SNIPPET_LENGTH = 500;
const DEFAULT_TIMEOUT_MS = 15_000;

export interface TrendItem {
  title: string;
  url: string;
  snippet: string;
  enriched: boolean;
}

export interface TrendSearchResult {
  items: TrendItem[];
  error?: string;
}

function tavilyHttpError(status: number): string {
  if (status === 401 || status === 403) {
    return `Trend search failed (Tavily HTTP ${status}): API key was rejected. Check Settings.`;
  }
  if (status === 429) {
    return "Trend search failed (Tavily HTTP 429): rate limit reached. Try again later.";
  }
  return `Trend search failed (Tavily HTTP ${status}).`;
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

export async function searchTavilyWithStatus(
  query: string,
  opts: { maxResults?: number; timeoutMs?: number } = {},
): Promise<TrendSearchResult> {
  if (!trendMode()) return { items: [] };
  const q = query.trim();
  if (!q) return { items: [] };
  const apiKey = process.env.TAVILY_API_KEY?.trim();
  if (!apiKey) {
    return { items: [], error: "Trend search failed: Tavily API key is missing in Settings." };
  }

  const rawMax =
    typeof opts.maxResults === "number" && Number.isFinite(opts.maxResults)
      ? Math.floor(opts.maxResults)
      : MAX_TAVILY_RESULTS;
  const maxResults = Math.min(Math.max(1, rawMax), MAX_TAVILY_RESULTS);
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  recordTavilyCall();

  let data: TavilyResponseRaw;
  try {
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
      const timedOut = controller.signal.aborted;
      console.warn(`[trends] provider=tavily status=${timedOut ? "timeout" : "network_error"}`);
      return {
        items: [],
        error: timedOut ? "Trend search timed out." : "Trend search failed: network error.",
      };
    }

    if (!res.ok) {
      console.warn(`[trends] provider=tavily status=http_${res.status}`);
      return { items: [], error: tavilyHttpError(res.status) };
    }

    try {
      data = (await res.json()) as TavilyResponseRaw;
    } catch {
      const timedOut = controller.signal.aborted;
      console.warn(`[trends] provider=tavily status=${timedOut ? "timeout" : "invalid_json"}`);
      return {
        items: [],
        error: timedOut
          ? "Trend search timed out."
          : "Trend search failed: invalid response from Tavily.",
      };
    }
  } finally {
    clearTimeout(timer);
  }

  if (!Array.isArray(data.results)) {
    return { items: [], error: "Trend search failed: unexpected response format from Tavily." };
  }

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
  return { items };
}

export async function searchTavily(
  query: string,
  opts: { maxResults?: number; timeoutMs?: number } = {},
): Promise<TrendItem[]> {
  return (await searchTavilyWithStatus(query, opts)).items;
}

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

  let data: FirecrawlResponseRaw;
  try {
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
    }

    if (!res.ok) {
      console.warn(`[trends] provider=firecrawl status=http_${res.status}`);
      return null;
    }

    try {
      data = (await res.json()) as FirecrawlResponseRaw;
    } catch {
      console.warn("[trends] provider=firecrawl status=invalid_json");
      return null;
    }
  } finally {
    clearTimeout(timer);
  }

  if (data?.success === false) return null;

  const markdown = data?.data?.markdown;
  const description = data?.data?.metadata?.description;
  const excerpt = cleanSnippet(typeof markdown === "string" && markdown.trim() ? markdown : description);
  if (!excerpt) return null;

  console.log("[trends] provider=firecrawl status=ok");
  return excerpt;
}
