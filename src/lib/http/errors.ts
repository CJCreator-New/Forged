export abstract class HttpError extends Error {
  abstract readonly status: number;
  readonly reasons?: string[];

  constructor(message: string, reasons?: string[]) {
    super(message);
    this.name = new.target.name;
    if (reasons) this.reasons = reasons;
  }
}

export class ValidationError extends HttpError {
  readonly status = 400;
}

export class NotFoundError extends HttpError {
  readonly status = 404;
}

export class ConflictError extends HttpError {
  readonly status = 409;
}

export class UnprocessableError extends HttpError {
  readonly status = 422;
}

export class UpstreamError extends HttpError {
  readonly status = 502;
}

export const UPSTREAM_MESSAGE = "The model provider did not answer. Check Settings and try again.";

export function conflictAs(message: string): (err: unknown) => never {
  return (err) => {
    if (err instanceof ConflictError) throw new ConflictError(message);
    throw err;
  };
}
