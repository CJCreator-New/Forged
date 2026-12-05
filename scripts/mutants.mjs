// Re-introduces each historical bug and checks that its property test now fails.
// A mutant that survives (tests still pass) means the regression test does not guard the bug.
// Usage: npm run mutants            (all)   |   npm run mutants -- <id>   (one)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { MUTANTS } from "./mutants.list.mjs";

const only = process.argv[2];
let survived = 0;
const report = path.join(os.tmpdir(), `mutants-${process.pid}.json`);
const run = (m) => {
  execFileSync("npx", ["vitest", "run", m.test, "-t", m.title, "--reporter=json", `--outputFile=${report}`], {
    stdio: "pipe",
    env: { ...process.env, FC_RUNS: "500" },
  });
  return fs.readFileSync(report, "utf8");
};

for (const m of MUTANTS.filter((x) => !only || x.id === only)) {
  // Baseline: the guarding test must exist and pass on the real code, or a "kill" proves nothing.
  const base = JSON.parse(run(m));
  if (base.numPassedTests === 0) throw new Error(`${m.id}: title "${m.title}" matches no passing test`);
  const originals = new Map();
  try {
    for (const { file, find, replace } of m.edits) {
      if (!originals.has(file)) originals.set(file, fs.readFileSync(file, "utf8"));
      const cur = fs.readFileSync(file, "utf8");
      if (!cur.includes(find)) throw new Error(`${m.id}: snippet not found in ${file} (code moved? update the mutant)`);
      fs.writeFileSync(file, cur.replace(find, replace));
    }
    let killed = false;
    try {
      run(m);
    } catch {
      killed = true;
    }
    console.log(`${killed ? "killed  " : "SURVIVED"} ${m.id}  (${m.bug})`);
    if (!killed) survived++;
  } finally {
    for (const [file, src] of originals) fs.writeFileSync(file, src);
  }
}
if (survived) {
  console.error(`${survived} mutant(s) survived`);
  process.exit(1);
}
