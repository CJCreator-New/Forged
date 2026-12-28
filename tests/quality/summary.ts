import { test } from "@playwright/test";
import { format, ledgerDir, readLedger, totals } from "./lib/report";

test("quality summary", () => {
  const entries = readLedger(ledgerDir(test.info()));
  const checks = Array.from(new Set(entries.map((e) => e.check)));
  const lines: string[] = [];
  for (const check of checks) {
    const list = entries.filter((e) => e.check === check);
    const failed = list.filter((e) => e.failures.length > 0);
    lines.push(`${check} runs=${list.length} pass=${list.length - failed.length} fail=${failed.length}${check === "selftest" ? "" : ` ${format(totals(list))}`}`);
    for (const e of failed) lines.push(`  ${check} ${e.state} ${e.variant}: ${e.failures[0]}${e.failures.length > 1 ? ` (+${e.failures.length - 1} more)` : ""}`);
  }
  if (lines.length === 0) lines.push("no quality results were recorded in this run");
  for (const line of lines) console.log(`[quality:summary] ${line}`);
  test.info().annotations.push({ type: "quality:summary", description: lines.filter((l) => !l.startsWith("  ")).join(" | ") });
});
