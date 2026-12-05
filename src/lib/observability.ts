import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";

const requestStorage = new AsyncLocalStorage<{ requestId: string }>();

function getRequestId(): string | undefined {
  return requestStorage.getStore()?.requestId;
}

function runWithRequestContext<T>(requestId: string, fn: () => Promise<T>): Promise<T> {
  return requestStorage.run({ requestId }, fn);
}

const SECRET_ENV_NAME = /(?:_API_KEY|_TOKEN|_SECRET)$/;

/**
 * Replaces any secret env value (API keys, tokens) found in a log line with [redacted].
 * Also matches the JSON-escaped form, because log lines are JSON. Longest first, so a secret that
 * starts with another secret is not left half-redacted.
 */
export function redactSecrets(line: string): string {
  const forms = new Set<string>();
  for (const [name, value] of Object.entries(process.env)) {
    const v = value?.trim();
    if (!SECRET_ENV_NAME.test(name) || !v || v.length < 8) continue;
    forms.add(v);
    forms.add(JSON.stringify(v).slice(1, -1));
  }
  if (forms.size === 0) return line;
  // One pass, longest form first: a replacement can never cut into another secret.
  const escape = (f: string) => f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp([...forms].sort((a, b) => b.length - a.length).map(escape).join("|"), "g");
  return line.replace(pattern, "[redacted]");
}

export function logStructured(event: string, fields: Record<string, unknown>): void {
  const payload = {
    ts: new Date().toISOString(),
    event,
    ...(getRequestId() ? { requestId: getRequestId() } : {}),
    ...fields,
  };
  console.log(redactSecrets(JSON.stringify(payload)));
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
