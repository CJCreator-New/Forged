import type { IconName } from "../../components/ui/Icon";
import type { DraftResult } from "./helpers";

export type ChannelStatus = "failed" | "working" | "error" | "fix" | "unsaved" | "review" | "exported" | "reviewed" | "passed";

export type ChannelFacts = {
  hasPath: boolean;
  busy: boolean;
  error: boolean;
  passed: boolean;
  dirty: boolean;
  reviewRequired: boolean;
  reviewed: boolean;
  exported: boolean;
};

export type ChannelSnapshot = { status: ChannelStatus; chars: number; passed: boolean };

export function channelStatus(f: ChannelFacts): ChannelStatus {
  if (!f.hasPath) return "failed";
  if (f.busy) return "working";
  if (f.error) return "error";
  if (!f.passed) return "fix";
  if (f.dirty) return "unsaved";
  if (f.reviewRequired && !f.reviewed) return "review";
  if (f.exported) return "exported";
  if (f.reviewRequired) return "reviewed";
  return "passed";
}

export function initialSnapshot(r: Pick<DraftResult, "path" | "body" | "passed" | "review_required" | "status">): ChannelSnapshot {
  const hasPath = r.path !== "";
  const status = channelStatus({
    hasPath,
    busy: false,
    error: false,
    passed: r.passed,
    dirty: false,
    reviewRequired: Boolean(r.review_required),
    reviewed: r.status === "reviewed",
    exported: r.status === "exported",
  });
  return { status, chars: r.body.length, passed: hasPath && r.passed };
}

export function sameSnapshot(a: ChannelSnapshot | undefined, b: ChannelSnapshot): boolean {
  return a !== undefined && a.status === b.status && a.chars === b.chars && a.passed === b.passed;
}

export function tabName(channel: string, status: string, chars: number | null): string {
  if (chars === null) return `${channel}, ${status}`;
  return `${channel}, ${status}, ${chars} ${chars === 1 ? "character" : "characters"}`;
}

export type StatusLook = { label: string; icon: IconName; ink: string };

export const STATUS_LOOK: Record<ChannelStatus, StatusLook> = {
  failed: { label: "not drafted", icon: "circle-x", ink: "text-danger-text" },
  working: { label: "working", icon: "loader-circle", ink: "text-subtle" },
  error: { label: "action failed", icon: "circle-alert", ink: "text-danger-text" },
  fix: { label: "needs a fix", icon: "triangle-alert", ink: "text-danger-text" },
  unsaved: { label: "unsaved edits", icon: "pencil", ink: "text-warning-text" },
  review: { label: "needs review", icon: "eye", ink: "text-warning-text" },
  exported: { label: "exported", icon: "download", ink: "text-success-text" },
  reviewed: { label: "reviewed", icon: "shield-check", ink: "text-success-text" },
  passed: { label: "passed", icon: "circle-check", ink: "text-success-text" },
};
