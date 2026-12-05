// Shared fast-check settings. CI runs a quick pass; `npm run fuzz` runs 10k cases per property.
import fc from "fast-check";

export const RUNS = Number(process.env.FC_RUNS ?? 200);
export const SEED = process.env.FC_SEED ? Number(process.env.FC_SEED) : undefined;

/** fc.assert with the repo's run count. Async properties are awaited. */
export function check<Ts extends [unknown, ...unknown[]]>(prop: fc.IProperty<Ts> | fc.IAsyncProperty<Ts>, runs = RUNS) {
  return fc.assert(prop as fc.IAsyncProperty<Ts>, { numRuns: runs, seed: SEED, endOnFailure: true });
}

export { fc };
