import fs from "node:fs";
import path from "node:path";
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";
import { ROOT } from "./scan";

const BASELINE_FILE = path.join(ROOT, "config/comment-baseline.json");

async function countComments(): Promise<Record<string, number>> {
  const eslint = new ESLint({ cwd: ROOT, ruleFilter: ({ ruleId }) => ruleId === "local/no-comments", overrideConfig: { rules: { "local/no-comments": ["error", { baseline: {} }] } } });
  const counts: Record<string, number> = {};
  for (const result of await eslint.lintFiles(["."])) {
    const n = result.messages.filter((m) => m.ruleId === "local/no-comments").length;
    if (n > 0) counts[path.relative(ROOT, result.filePath).split(path.sep).join("/")] = n;
  }
  return counts;
}

describe("comment ratchet", () => {
  it("baseline matches the real comment count per file, so it can only go down", { timeout: 120_000 }, async () => {
    const baseline: Record<string, number> = JSON.parse(fs.readFileSync(BASELINE_FILE, "utf8"));
    const actual = await countComments();
    if (process.env.UPDATE_COMMENT_BASELINE) {
      const lowered = Object.entries(baseline)
        .map(([f, n]) => [f, Math.min(n, actual[f] ?? 0)] as const)
        .filter(([, n]) => n > 0)
        .sort(([a], [b]) => a.localeCompare(b));
      fs.writeFileSync(BASELINE_FILE, `${JSON.stringify(Object.fromEntries(lowered), null, 2)}\n`);
      return;
    }
    const tooHigh = Object.keys(baseline).filter((f) => (actual[f] ?? 0) < baseline[f]);
    expect(tooHigh, "Comments were removed, so lower config/comment-baseline.json: run `UPDATE_COMMENT_BASELINE=1 npx vitest run comment-ratchet` (PowerShell: `$env:UPDATE_COMMENT_BASELINE=1; npx vitest run comment-ratchet`) and commit the file (ADR 0007 rule 3)").toEqual([]);
    expect(actual, "A file has more comments than config/comment-baseline.json allows: delete the new comments (decisions go in docs/adr, unclear code gets renamed). Never raise the baseline (ADR 0007)").toEqual(Object.fromEntries(Object.entries(baseline).filter(([, n]) => n > 0)));
  });
});
