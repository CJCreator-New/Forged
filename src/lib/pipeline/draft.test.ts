import { describe, expect, it, vi } from "vitest";
import type { ModelResult, Prompt } from "../gateway";
import { draftPost, lengthRetryNote, type DraftDeps, type DraftInput } from "./draft";
import { BODY_RANGES } from "./prompts";

const [MIN, MAX] = BODY_RANGES.facebook.medium;
const words = (n: number, lead = "Teams lose 42 hours.") => `${lead} ${"word ".repeat(Math.max(0, n - 4))}`.trim();
const GOOD = words(Math.round((MIN + MAX) / 2));
const SHORT = words(Math.max(4, Math.floor(MIN / 4)));

const result = (text: string, model = "m/a"): ModelResult => ({
  text,
  model,
  usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
  attempts: [model],
});

function makeDeps(adapt: string[], humanise?: (user: string) => unknown) {
  const calls: { task: string; prompt: Prompt }[] = [];
  const queue = [...adapt];
  const callModel = vi.fn(async (task: string, prompt: Prompt) => {
    calls.push({ task, prompt });
    const next = queue.shift();
    if (next === undefined) throw new Error("no more adapt responses");
    return result(next, `m/${calls.length}`);
  });
  const callJson = vi.fn(async (task: string, prompt: Prompt) => {
    calls.push({ task, prompt });
    if (!humanise) throw new Error("humanise not stubbed");
    return { data: humanise(prompt.user), model: "h/1", attempts: ["h/1"] };
  }) as unknown as DraftDeps["callJson"];
  const onModel = vi.fn();
  return { deps: { callModel, callJson, onModel }, calls, onModel };
}

function input(over: Partial<DraftInput> = {}): DraftInput {
  return {
    platform: "facebook",
    length: "medium",
    voice: "Plain voice.",
    user: (note) => (note ? `USER\n${note}` : "USER"),
    humanise: false,
    reviewRequired: false,
    softWarnings: true,
    ...over,
  };
}

describe("draftPost", () => {
  it("makes one adapt call when the first draft is in range", async () => {
    const { deps, calls, onModel } = makeDeps([GOOD]);
    const out = await draftPost(input(), deps);
    expect(calls.map((c) => c.task)).toEqual(["adapt"]);
    expect(out.body).toBe(GOOD);
    expect(out.raw).toBe(GOOD);
    expect(out.notes).toEqual([]);
    expect(out.humanised).toBe(false);
    expect(out.model).toBe("m/1");
    expect(out.attempts).toEqual(["m/1"]);
    expect(onModel).toHaveBeenCalledWith("adapt", "m/1");
    expect(calls[0].prompt.system).toContain("Plain voice.");
  });

  it("retries once with a length note and keeps the retry", async () => {
    const { deps, calls } = makeDeps([SHORT, GOOD]);
    const out = await draftPost(input(), deps);
    expect(calls.map((c) => c.task)).toEqual(["adapt", "adapt"]);
    expect(calls[1].prompt.user).toBe(`USER\n${lengthRetryNote("facebook", "medium", SHORT)}`);
    expect(out.body).toBe(GOOD);
    expect(out.model).toBe("m/2");
    expect(out.attempts).toEqual(["m/1", "m/2"]);
    expect(out.notes).toEqual([]);
  });

  it("notes length_miss when the retry is still out of range", async () => {
    const { deps } = makeDeps([SHORT, SHORT]);
    const out = await draftPost(input(), deps);
    expect(out.notes).toEqual(["length_miss"]);
    expect(out.body).toBe(SHORT);
  });

  it("humanises when the rewrite keeps every number", async () => {
    const rewrite = GOOD.replace("Teams", "Crews");
    const { deps, calls } = makeDeps([GOOD], () => ({ rewrite: `\`\`\`\n${rewrite}\n\`\`\``, changes: [] }));
    const out = await draftPost(input({ humanise: true }), deps);
    expect(calls.map((c) => c.task)).toEqual(["adapt", "humanise"]);
    expect(out.humanised).toBe(true);
    expect(out.body).toBe(rewrite);
    expect(out.raw).toBe(GOOD);
    expect(out.notes).toEqual([]);
  });

  it("keeps the raw draft and notes humanise_failed when a number is lost", async () => {
    const { deps } = makeDeps([GOOD], () => ({ rewrite: GOOD.replace("42", "many"), changes: [] }));
    const out = await draftPost(input({ humanise: true }), deps);
    expect(out.humanised).toBe(false);
    expect(out.body).toBe(GOOD);
    expect(out.notes).toEqual(["humanise_failed"]);
  });

  it.each(["   ", "```\n  \n```"])("keeps the raw draft when the rewrite of a text without digits is blank", async (rewrite) => {
    const plain = words(Math.round((MIN + MAX) / 2), "Teams lose many hours.");
    const { deps } = makeDeps([plain], () => ({ rewrite, changes: [] }));
    const out = await draftPost(input({ humanise: true }), deps);
    expect(out.humanised).toBe(false);
    expect(out.body).toBe(plain);
    expect(out.notes).toEqual(["humanise_failed"]);
  });

  it("notes humanise_failed when the humanise call throws", async () => {
    const { deps } = makeDeps([SHORT, SHORT]);
    const out = await draftPost(input({ humanise: true }), deps);
    expect(out.notes).toEqual(["length_miss", "humanise_failed"]);
  });

  it("skips humanise when the flag is off", async () => {
    const { deps, calls } = makeDeps([GOOD], () => ({ rewrite: "x", changes: [] }));
    await draftPost(input({ humanise: false }), deps);
    expect(calls.map((c) => c.task)).toEqual(["adapt"]);
  });

  it("lints the final body against the length tier", async () => {
    const ok = await draftPost(input(), makeDeps([GOOD]).deps);
    expect(ok.lint.passed).toBe(true);
    const miss = await draftPost(input(), makeDeps([SHORT, SHORT]).deps);
    expect(miss.lint.hard.map((i) => i.id)).toContain("H5-length");
  });

  it("propagates adapt failures", async () => {
    const { deps } = makeDeps([]);
    await expect(draftPost(input(), deps)).rejects.toThrow("no more adapt responses");
  });
});
