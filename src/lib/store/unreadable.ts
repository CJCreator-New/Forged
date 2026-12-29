import { UnprocessableError } from "../http/errors";
import { FrontmatterError, type UnreadableFile } from "../schemas/post";
import { isEnoent } from "./fs-utils";

type RawError = { name?: string; code?: unknown; reason?: unknown; mark?: { line?: unknown } };

function unreadableReason(err: unknown): string {
  if (err instanceof FrontmatterError) return err.detail;
  const e = (err ?? {}) as RawError;
  if (e.name === "YAMLException") {
    const line = typeof e.mark?.line === "number" ? ` on line ${e.mark.line + 1}` : "";
    return `YAML error${line}: ${typeof e.reason === "string" ? e.reason : "the text between the --- lines is not valid"}.`;
  }
  if (err instanceof SyntaxError) return "The file is not valid JSON.";
  return typeof e.code === "string" ? `The file could not be opened (${e.code}).` : "The file could not be read.";
}

export class UnreadableFileError extends UnprocessableError {
  readonly file: UnreadableFile;

  constructor(path: string, err: unknown) {
    const error = unreadableReason(err);
    super(`content/${path}: ${error.replace(/\.$/, "")}. This file was not changed. Fix it by hand, then try again.`);
    this.file = { path, error };
  }
}

export function toUnreadable(path: string, err: unknown): UnreadableFileError {
  return err instanceof UnreadableFileError ? err : new UnreadableFileError(path, err);
}

export function throwUnreadable(path: string): (err: unknown) => never {
  return (err) => {
    throw isEnoent(err) ? err : toUnreadable(path, err);
  };
}

export function isYamlError(err: unknown): boolean {
  return (err as RawError | null)?.name === "YAMLException";
}
