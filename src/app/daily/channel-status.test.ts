import { describe, expect, it } from "vitest";
import { channelStatus, initialSnapshot, sameSnapshot, STATUS_LOOK, tabName, type ChannelFacts, type ChannelStatus } from "./channel-status";

const clean: ChannelFacts = {
  hasPath: true,
  busy: false,
  error: false,
  passed: true,
  dirty: false,
  reviewRequired: false,
  reviewed: false,
  exported: false,
};

describe("channel status", () => {
  it("is passed for a clean draft", () => {
    expect(channelStatus(clean)).toBe("passed");
  });

  it("ranks problems above progress", () => {
    const all: ChannelFacts = { ...clean, busy: true, error: true, passed: false, dirty: true, reviewRequired: true, exported: true };
    expect(channelStatus({ ...all, hasPath: false })).toBe("failed");
    expect(channelStatus(all)).toBe("working");
    expect(channelStatus({ ...all, busy: false })).toBe("error");
    expect(channelStatus({ ...all, busy: false, error: false })).toBe("fix");
    expect(channelStatus({ ...all, busy: false, error: false, passed: true })).toBe("unsaved");
    expect(channelStatus({ ...all, busy: false, error: false, passed: true, dirty: false })).toBe("review");
  });

  it("shows exported, then reviewed, once nothing needs attention", () => {
    expect(channelStatus({ ...clean, exported: true })).toBe("exported");
    expect(channelStatus({ ...clean, reviewRequired: true, reviewed: true, exported: true })).toBe("exported");
    expect(channelStatus({ ...clean, reviewRequired: true, reviewed: true })).toBe("reviewed");
    expect(channelStatus({ ...clean, reviewed: true })).toBe("passed");
  });

  it("derives the first snapshot from a draft result", () => {
    expect(initialSnapshot({ path: "daily/x/linkedin.md", body: "abc", passed: true })).toEqual({ status: "passed", chars: 3, passed: true });
    expect(initialSnapshot({ path: "daily/x/linkedin.md", body: "abcd", passed: false })).toEqual({ status: "fix", chars: 4, passed: false });
    expect(initialSnapshot({ path: "", body: "", passed: true })).toEqual({ status: "failed", chars: 0, passed: false });
    expect(initialSnapshot({ path: "p", body: "a", passed: true, review_required: true }).status).toBe("review");
    expect(initialSnapshot({ path: "p", body: "a", passed: true, review_required: true, status: "reviewed" }).status).toBe("reviewed");
    expect(initialSnapshot({ path: "p", body: "a", passed: true, status: "exported" }).status).toBe("exported");
  });

  it("compares snapshots by value", () => {
    const snap = { status: "passed" as const, chars: 3, passed: true };
    expect(sameSnapshot(undefined, snap)).toBe(false);
    expect(sameSnapshot({ ...snap }, snap)).toBe(true);
    expect(sameSnapshot({ ...snap, chars: 4 }, snap)).toBe(false);
    expect(sameSnapshot({ ...snap, status: "fix" }, snap)).toBe(false);
    expect(sameSnapshot({ ...snap, passed: false }, snap)).toBe(false);
  });

  it("names a tab by channel, status and size", () => {
    expect(tabName("LinkedIn", "passed", 283)).toBe("LinkedIn, passed, 283 characters");
    expect(tabName("Instagram", "needs a fix", 1)).toBe("Instagram, needs a fix, 1 character");
    expect(tabName("Facebook", "not drafted", null)).toBe("Facebook, not drafted");
  });

  it("gives every status words and an icon, never colour alone", () => {
    const statuses: ChannelStatus[] = ["failed", "working", "error", "fix", "unsaved", "review", "exported", "reviewed", "passed"];
    for (const status of statuses) {
      expect(STATUS_LOOK[status].label).not.toBe("");
      expect(STATUS_LOOK[status].icon).not.toBe("");
      expect(STATUS_LOOK[status].ink).toMatch(/^text-(danger|warning|success)-text$|^text-subtle$/);
    }
  });
});
