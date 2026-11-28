// In-memory session counters for Tavily and Firecrawl API calls.

export interface SearchCallCounts {
  tavily: number;
  firecrawl: number;
  total: number;
}

let tavilyCalls = 0;
let firecrawlCalls = 0;

export function recordTavilyCall(): void {
  tavilyCalls += 1;
}

export function recordFirecrawlCall(): void {
  firecrawlCalls += 1;
}

export function getSearchCallCounts(): SearchCallCounts {
  return {
    tavily: tavilyCalls,
    firecrawl: firecrawlCalls,
    total: tavilyCalls + firecrawlCalls,
  };
}

export function resetSearchCallCounts(): void {
  tavilyCalls = 0;
  firecrawlCalls = 0;
}
