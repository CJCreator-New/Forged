import { lintPost, type Issue } from "../linter";
import { assertDate, assertPlatform, postPath, type Platform } from "../store/daily";
import type { MarkdownDoc } from "../store/markdown";
import { assertWeek as assertStoreWeek } from "../store/weeks";


export class ExportValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ExportValidationError";
  }
}

export class ExportNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ExportNotFoundError";
  }
}

export class ExportBlockedError extends Error {
  readonly reasons: string[];
  readonly hardFails: string[];
  readonly reviewBlocked: boolean;

  constructor(
    message: string,
    details: { reasons: string[]; hardFails: string[]; reviewBlocked: boolean },
  ) {
    super(message);
    this.name = "ExportBlockedError";
    this.reasons = details.reasons;
    this.hardFails = details.hardFails;
    this.reviewBlocked = details.reviewBlocked;
  }
}

export function isEnoent(err: unknown): boolean {
  return (err as NodeJS.ErrnoException | null)?.code === "ENOENT";
}

export function assertWeek(value: unknown): string {
  try {
    return assertStoreWeek(value);
  } catch (err) {
    throw new ExportValidationError(err instanceof Error ? err.message : "Week must be in YYYY-Www format (for example 2026-W48).");
  }
}

export function validatePostTarget(input: {
  date: unknown;
  channel: unknown;
  week?: unknown;
  scope?: unknown;
}): { date: string; channel: Platform; week?: string } {
  let date: string;
  let channel: Platform;
  try {
    date = assertDate(input.date);
    channel = assertPlatform(input.channel);
  } catch (err) {
    throw new ExportValidationError(err instanceof Error ? err.message : "Invalid date or channel.");
  }

  if (input.scope !== undefined && input.scope !== "daily" && input.scope !== "week") {
    throw new ExportValidationError('Scope must be "daily" or "week".');
  }

  let week: string | undefined;
  if (input.week !== undefined && input.week !== null && input.week !== "") {
    week = assertWeek(input.week);
  }

  if (input.scope === "week" && !week) {
    throw new ExportValidationError("Week is required when scope is week.");
  }
  if (input.scope === "daily" && week) {
    throw new ExportValidationError("Do not pass week when scope is daily.");
  }

  return { date, channel, ...(week ? { week } : {}) };
}

export function resolvePostRelativePath(target: {
  date: string;
  channel: Platform;
  week?: string;
}): string {
  if (target.week) {
    return `weeks/${target.week}/days/${target.date}/${target.channel}.md`;
  }
  return postPath(target.date, target.channel);
}

export function resolveDeckRelativePaths(target: {
  date: string;
  channel: Platform;
  week?: string;
}): string[] {
  if (target.week) {
    return [
      `weeks/${target.week}/days/${target.date}/decks/${target.channel}-deck.json`,
      `weeks/${target.week}/days/${target.date}/${target.channel}-deck.json`,
    ];
  }
  return [`daily/${target.date}/decks/${target.channel}-deck.json`];
}

export function resolveRendersRelativeDir(target: {
  date: string;
  channel: Platform;
  week?: string;
}): string {
  if (target.week) {
    return `weeks/${target.week}/days/${target.date}/renders/${target.channel}`;
  }
  return `daily/${target.date}/renders/${target.channel}`;
}

function extractStoredIssues(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item === "string" && item.trim() !== "") {
      out.push(item.trim());
    } else if (item && typeof item === "object") {
      const rec = item as Record<string, unknown>;
      const id = typeof rec.id === "string" ? rec.id.trim() : "";
      const message = typeof rec.message === "string" ? rec.message.trim() : "";
      if (id && message) out.push(`${id}: ${message}`);
      else if (message) out.push(message);
      else if (id) out.push(id);
    }
  }
  return out;
}

function formatLiveIssue(issue: Issue): string {
  return `${issue.id}: ${issue.message}`;
}

export interface ExportGateResult {
  allowed: boolean;
  hardFails: string[];
  softWarnings: string[];
  reviewRequired: boolean;
  reviewed: boolean;
  reviewBlocked: boolean;
  reasons: string[];
}

export function evaluatePostExportGate(doc: MarkdownDoc, platform: Platform): ExportGateResult {
  const data = doc.data ?? {};
  const lintObj =
    data.lint && typeof data.lint === "object" && !Array.isArray(data.lint)
      ? (data.lint as Record<string, unknown>)
      : {};

  const storedHard = [
    ...extractStoredIssues(lintObj.hard),
    ...extractStoredIssues(lintObj.hardFails),
  ];
  const storedSoft = extractStoredIssues(lintObj.soft);

  const reviewRequired = data.review_required === true;
  const reviewed = data.reviewed === true || data.status === "reviewed" || data.status === "exported";
  const reviewBlocked = reviewRequired && !reviewed;

  const live = lintPost({
    platform,
    body: doc.body.trim(),
    reviewRequired,
    softWarnings: true,
  });

  const hardSet = new Set<string>(storedHard);
  for (const issue of live.hard) {
    hardSet.add(formatLiveIssue(issue));
  }
  const hardFails = Array.from(hardSet);

  const softSet = new Set<string>(storedSoft);
  for (const issue of live.soft) {
    softSet.add(formatLiveIssue(issue));
  }
  const softWarnings = Array.from(softSet);

  const reasons: string[] = [];
  if (hardFails.length > 0) {
    reasons.push(`Hard lint failed: ${hardFails.join("; ")}`);
  }
  if (reviewBlocked) {
    reasons.push("Review required before export (review_required is true and reviewed is not true).");
  }

  return {
    allowed: hardFails.length === 0 && !reviewBlocked,
    hardFails,
    softWarnings,
    reviewRequired,
    reviewed,
    reviewBlocked,
    reasons,
  };
}
