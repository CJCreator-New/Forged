import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";

const requestStorage = new AsyncLocalStorage<{ requestId: string }>();

export function getRequestId(): string | undefined {
  return requestStorage.getStore()?.requestId;
}

export function runWithRequestContext<T>(requestId: string, fn: () => Promise<T>): Promise<T> {
  return requestStorage.run({ requestId }, fn);
}

export function logStructured(event: string, fields: Record<string, unknown>): void {
  const payload = {
    ts: new Date().toISOString(),
    event,
    ...(getRequestId() ? { requestId: getRequestId() } : {}),
    ...fields,
  };
  console.log(JSON.stringify(payload));
}

export async function withApiObservability(
  route: string,
  request: Request,
  handler: () => Promise<Response>,
): Promise<Response> {
  const requestId = request.headers.get("x-request-id")?.trim() || randomUUID();
  const startedAt = Date.now();
  return runWithRequestContext(requestId, async () => {
    try {
      const res = await handler();
      logStructured("api.request", {
        route,
        method: request.method,
        status: res.status,
        durationMs: Date.now() - startedAt,
      });
      return res;
    } catch (err) {
      logStructured("api.error", {
        route,
        method: request.method,
        status: 500,
        durationMs: Date.now() - startedAt,
        error: err instanceof Error ? err.name : "UnknownError",
      });
      throw err;
    }
  });
}
