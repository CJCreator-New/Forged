// Client-side fetch helpers for the UI. Every function here resolves; none throws.
// Routes answer errors as `{ error }` (some add `message` or `reasons`), which errorText reads.

export type Json = Record<string, unknown>;
export type ApiResult<T = Json> = { ok: boolean; status: number; data: T };

export const NETWORK_ERROR = "Could not reach the app. Is it still running?";

export interface ApiJsonInit {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  keepalive?: boolean;
  signal?: AbortSignal;
  /** Copies differ: "Could not reach the app." vs the default. */
  networkError?: string;
}

/** JSON in, JSON out. Never throws. FormData bodies are sent as-is, without a JSON header. Status 0 means no response. */
export async function apiJson<T = Json>(url: string, init: ApiJsonInit = {}): Promise<ApiResult<T>> {
  const { method, body, keepalive, signal, networkError = NETWORK_ERROR } = init;
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  const req: RequestInit = { method: method ?? (body === undefined ? "GET" : "POST") };
  if (body !== undefined) {
    req.body = isForm ? (body as FormData) : JSON.stringify(body);
    if (!isForm) req.headers = { "Content-Type": "application/json" };
  }
  if (keepalive) req.keepalive = true;
  if (signal) req.signal = signal;
  let res: Response;
  try {
    res = await fetch(url, req);
  } catch {
    return { ok: false, status: 0, data: { error: networkError } as T };
  }
  const data = (await res.json().catch(() => ({}))) as T;
  return { ok: res.ok, status: res.status, data };
}

export type ApiRawResult = { ok: boolean; status: number; res: Response | null; data: Json };

/** Raw Response for downloads. On a non-ok answer, `data` holds the parsed JSON error body. Never throws. */
export async function apiRaw(url: string, init: RequestInit & { networkError?: string } = {}): Promise<ApiRawResult> {
  const { networkError = NETWORK_ERROR, ...req } = init;
  let res: Response;
  try {
    res = await fetch(url, req);
  } catch {
    return { ok: false, status: 0, res: null, data: { error: networkError } };
  }
  if (res.ok) return { ok: true, status: res.status, res, data: {} };
  const data = (await res.json().catch(() => ({}))) as Json;
  return { ok: false, status: res.status, res, data };
}

/** `data.error`, else `data.message` (opt-in), else fallback. With `reasons`, appends `data.reasons` joined by spaces. */
export function errorText(data: unknown, fallback: string, opts: { useMessage?: boolean; reasons?: boolean } = {}): string {
  const d = data !== null && typeof data === "object" ? (data as Json) : {};
  let text = fallback;
  if (typeof d.error === "string" && d.error.trim()) text = d.error;
  else if (opts.useMessage && typeof d.message === "string" && d.message.trim()) text = d.message;
  if (opts.reasons && Array.isArray(d.reasons)) {
    const extra = d.reasons.filter((r): r is string => typeof r === "string" && r.trim() !== "");
    if (extra.length) text = `${text} ${extra.join(" ")}`;
  }
  return text;
}

/** Saves a blob through a temporary link. revokeDelayMs: 0 revokes at once (default); the ZIP export uses 1000. */
export function downloadBlob(blob: Blob, filename: string, opts: { revokeDelayMs?: number } = {}): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  const delay = opts.revokeDelayMs ?? 0;
  if (delay > 0) setTimeout(() => URL.revokeObjectURL(url), delay);
  else URL.revokeObjectURL(url);
}

/** Today's date in the browser's time zone, as YYYY-MM-DD. */
export function todayLocal(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}
