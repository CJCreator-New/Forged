import { spawnSync } from "node:child_process";
import path from "node:path";

const vitest = path.join(process.cwd(), "node_modules", "vitest", "vitest.mjs");
const result = spawnSync(
  process.execPath,
  [vitest, "run", "src/properties", "--testTimeout=300000", ...process.argv.slice(2)],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      FC_RUNS: process.env.FC_RUNS ?? "10000",
    },
  },
);

if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
