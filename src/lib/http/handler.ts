import { z } from "zod";
import { rejectIfNotLocal } from "../local-guard";
import { logStructured, withApiObservability } from "../observability";
import { HttpError, isAbortError, UPSTREAM_MESSAGE, UpstreamError, ValidationError } from "./errors";

export const BAD_JSON = "Send the request as JSON.";
export const GENERIC_ERROR = "Something went wrong. Check Settings and try again.";

type Schema<T> = z.ZodType<T, z.ZodTypeDef, unknown>;
type Params = Record<string, string | string[] | undefined>;

export interface RouteContext<B, Q> {
  request: Request;
  signal: AbortSignal;
  body: B;
  query: Q;
  params: Params;
}

export interface RouteOptions<B, Q> {
  body?: Schema<B>;
  query?: Schema<Q>;
  error?: string;
}

function issueText(error: z.ZodError): string {
  const issue = error.issues[0];
  if (!issue) return "The request is not valid.";
  const field = issue.path.join(".");
  const generic = z.defaultErrorMap(issue, { defaultError: issue.message, data: undefined }).message === issue.message;
  return field && generic ? `${field}: ${issue.message}` : issue.message;
}

function validate<T>(schema: Schema<T>, input: unknown): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new ValidationError(issueText(parsed.error));
  return parsed.data;
}

async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ValidationError(BAD_JSON);
  }
}

function errorResponse(err: unknown, name: string, fallback = GENERIC_ERROR): Response {
  if (isAbortError(err)) {
    return Response.json({ error: "Request cancelled." }, { status: 499 });
  }
  if (err instanceof HttpError && !(err instanceof UpstreamError)) {
    return Response.json(
      { error: err.message, ...(err.reasons ? { reasons: err.reasons } : {}) },
      { status: err.status },
    );
  }
  logStructured("api.failed", {
    route: name,
    error: err instanceof Error ? `${err.name}: ${err.message}` : String(err),
  });
  if (err instanceof UpstreamError) return Response.json({ error: UPSTREAM_MESSAGE }, { status: err.status });
  return Response.json({ error: fallback }, { status: 500 });
}

export function route<B = undefined, Q = undefined>(
  opts: RouteOptions<B, Q>,
  fn: (ctx: RouteContext<B, Q>) => unknown,
): (request: Request, context?: { params: Promise<Params> }) => Promise<Response> {
  return async (request, context) => {
    const name = new URL(request.url).pathname;
    return withApiObservability(name, request, async () => {
      const denied = rejectIfNotLocal(request);
      if (denied) return denied;
      try {
        const query = opts.query
          ? validate(opts.query, Object.fromEntries(new URL(request.url).searchParams))
          : (undefined as Q);
        const body = opts.body ? validate(opts.body, await readJson(request)) : (undefined as B);
        const params = context?.params ? await context.params : {};
        if (request.signal.aborted) {
          return Response.json({ error: "Request cancelled." }, { status: 499 });
        }
        const out = await fn({ request, signal: request.signal, body, query, params });
        return out instanceof Response ? out : Response.json(out);
      } catch (err) {
        return errorResponse(err, name, opts.error);
      }
    });
  };
}
