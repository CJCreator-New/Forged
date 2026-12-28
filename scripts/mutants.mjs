import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { MUTANTS } from "./mutants.list.mjs";

const exec = promisify(execFile);
const only = process.argv[2];
const root = process.cwd();
const vitest = path.join(root, "node_modules", "vitest", "vitest.mjs");

async function makeSandbox(name) {
  const dir = path.join(temp, name);
  const { stdout } = await exec("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { maxBuffer: 1 << 26 });
  for (const file of stdout.split("\0").filter((f) => f && fs.existsSync(f))) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.copyFileSync(file, path.join(dir, file));
  }
  fs.symlinkSync(path.join(root, "node_modules"), path.join(dir, "node_modules"), "junction");
  return dir;
}

async function runTests(dir, m) {
  const report = path.join(dir, "mutants-report.json");
  fs.rmSync(report, { force: true });
  const args = [vitest, "run", m.test, "-t", m.title, "--reporter=json", `--outputFile=${report}`];
  const failed = await exec(process.execPath, args, { cwd: dir, env: { ...process.env, FC_RUNS: "500" }, maxBuffer: 1 << 26 }).then(() => false, () => true);
  if (!fs.existsSync(report)) throw new Error(`${m.id}: vitest wrote no report`);
  const { numPassedTests, numFailedTests } = JSON.parse(fs.readFileSync(report, "utf8"));
  return { failed, passedCount: numPassedTests, failedCount: numFailedTests };
}

async function check(dir, m) {
  const originals = new Map();
  try {
    const base = await runTests(dir, m);
    if (base.failed || base.passedCount === 0) throw new Error(`${m.id}: title "${m.title}" matches no passing test`);
    for (const { file, find, replace } of m.edits) {
      const target = path.join(dir, file);
      const cur = fs.readFileSync(target, "utf8");
      if (!originals.has(target)) originals.set(target, cur);
      if (!cur.includes(find)) throw new Error(`${m.id}: snippet not found in ${file} (code moved? update the mutant)`);
      fs.writeFileSync(target, cur.replace(find, () => replace));
    }
    const mutated = await runTests(dir, m);
    if (mutated.failed && mutated.failedCount === 0) throw new Error(`${m.id}: the mutated code did not load, so no test ran`);
    const killed = mutated.failed;
    console.log(`${killed ? "killed  " : "SURVIVED"} ${m.id}  (${m.bug})`);
    return killed;
  } catch (err) {
    console.error(`ERROR    ${err.message}`);
    return false;
  } finally {
    for (const [file, src] of originals) fs.writeFileSync(file, src);
  }
}

const queue = MUTANTS.filter((m) => !only || m.id === only);
const total = queue.length;
if (total === 0) throw new Error(`no mutant matches "${only}"`);
let bad = 0;
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "mutants-"));
try {
  const workers = Math.min(os.availableParallelism(), total);
  await Promise.all(
    Array.from({ length: workers }, async (_, i) => {
      const dir = await makeSandbox(String(i));
      for (let m = queue.shift(); m; m = queue.shift()) if (!(await check(dir, m))) bad++;
    }),
  );
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
console.log(`${total - bad} of ${total} mutants killed`);
if (bad) process.exitCode = 1;
