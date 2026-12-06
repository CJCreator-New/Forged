import type { ApiError, ApiKey, BodyOf, QueryOf, ResponseOf } from "../schemas/api";

export type { ApiError, ApiKey, BodyOf, QueryOf, ResponseOf };
export type Json = Record<string, unknown>;
export type ApiResult<T> = { ok: true; status: number; data: T } | { ok: false; status: number; data: ApiError };

export const NETWORK_ERROR = "Could not reach the app. Is it still running?";

export interface ApiJsonInit<K extends ApiKey> {
  body?: BodyOf<K>;
  query?: QueryOf<K>;
  keepalive?: boolean;
  signal?: AbortSignal;
  networkError?: string;
}

function urlOf(path: string, query: object | undefined): string {
  const pairs = Object.entries(query ?? {}).filter(([, v]) => v !== undefined);
  if (pairs.length === 0) return path;
  return `${path}?${pairs.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join("&")}`;
}

export async function apiJson<K extends ApiKey>(key: K, init: ApiJsonInit<K> = {}): Promise<ApiResult<ResponseOf<K>>> {
  const { body, query, keepalive, signal, networkError = NETWORK_ERROR } = init;
  const space = key.indexOf(" ");
  const url = urlOf(key.slice(space + 1), query);
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  const req: RequestInit = { method: key.slice(0, space) };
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
    return { ok: false, status: 0, data: { error: networkError } };
  }
  const data: unknown = await res.json().catch(() => ({}));
  return res.ok
    ? { ok: true, status: res.status, data: data as ResponseOf<K> }
    : { ok: false, status: res.status, data: data as ApiError };
}

export type ApiRawResult = { ok: boolean; status: number; res: Response | null; data: Json };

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

export function errorText(data: unknown, fallback: string): string {
  const d = data !== null && typeof data === "object" ? (data as Json) : {};
  return typeof d.error === "string" && d.error.trim() ? d.error : fallback;
}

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

export function todayLocal(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}
