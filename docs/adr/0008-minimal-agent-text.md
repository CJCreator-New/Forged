# 0008. Minimal agent text, pruned by a pre-registered ablation

Status: Accepted (2026-12-05)

## Context

Agents working in this repo loaded about 57 KB of prose: `Claude.md`, `README.md`, a PRD, user stories, a channel/slide spec, an architecture doc and a test plan. Nobody knew if any of it changed what agents produced. `Claude.md` also loaded inconsistently. Linux ignored it (case-sensitive), and on Windows it shadowed the Next.js block in `AGENTS.md`.

Prose costs tokens on every run, goes stale without failing anything, and can't be enforced.

## Decision

1. **Root text is `AGENTS.md` only**: the Next.js block plus five lines (done = `npm run check`, `content/` is owner data, no guessed model IDs, one stated assumption, owner preferences). `CLAUDE.md` is `@AGENTS.md`, so it loads the same on every OS.
2. **Agent text must earn its place by measurement.** Text was kept only if it won the ablation in `evals/agent-text/PREREG.md`, whose prune rule was written before any run:
   - More text stays only if its median run total beats the smaller set by at least 2 points (of 26) and its median judge score is no more than 1 lower. Ties go to the smaller set.
   - A non-auto-loaded doc that no run opened is deleted.
   - A probe that fails in 3 or more runs becomes a test or lint, not prose.
   - Cost and time are reported but don't decide anything.
3. **Rules live in guardrails, decisions in ADRs.** Anything an agent must obey goes in `src/guardrails/` or ESLint. Anything a human needs to know the reason for goes in `docs/adr/`. Neither is prose an agent has to remember.

## Options considered

| | A: full text (57 KB) | B: domain docs only | C: minimal root |
| --- | --- | --- | --- |
| Median run total (of 26) | 23 | 23 | 23 |
| Median judge score (of 10) | 8.0 | 8.0 | 8.0 |
| `npm run check` failures | 0/6 | 0/6 | 0/6 |
| Cost for 6 runs | $1.76 | $1.79 | $1.74 |
| Docs opened | `04-architecture` in 4 runs, `decisions.md` in 1 | none (only Next.js docs) | none (only Next.js docs) |
| Maintenance | High, goes stale silently | Medium | Low |

Sonnet agent, 2 tasks × 3 replicates per condition, hidden probes plus blinded Opus judging.

**Result:** all three tied, so the rule chose C. A and B both failed t1 probes p08–p10 (LinkedIn ≤3, Facebook ≤2, Instagram 3–5 hashtags) in every run. The channel spec contained those limits and agents still missed them. Rule 4 turned them into `src/guardrails/channel-limits.test.ts`.

**Follow-up (condition D, C plus new guardrails):** probes 11/11 in all 3 runs, but `npm run check` failed in 2 of 3. The guardrail fixed correctness and created friction. Its message has to tell the agent what to do.

## Trade-off analysis

- **What we lose:** a human-readable product spec. New contributors rebuild context from code, tests and ADRs. For a single-owner local app that's acceptable. A team would need it back, written for people.
- **Statistical power is thin:** n=3 per cell and a ceiling effect (23/26 everywhere). The ablation shows the prose didn't help on these two tasks, not that it never helps. The tie-goes-to-smaller rule exists so we don't keep text because of noise.
- **Tests beat prose here:** the only repeated failure got fixed by a test. The prose describing it didn't help.

## Consequences

- Easier: every agent run starts from about 230 words. Rules are enforced by `npm run check` and can't go stale silently.
- Harder: adding agent text now needs evidence. Re-run the harness with the new text as a condition, or turn the rule into a guardrail.
- Revisit:
  - When tasks move beyond CRUD routes (prompts, voice, design), the 2-task suite may not represent the work.
  - Find out why D failed `check` 2 of 3 times and make guardrail failures say how to fix them.
  - Re-run if the agent model changes.

## Code

`AGENTS.md`, `CLAUDE.md`, `evals/agent-text/` (`PREREG.md`, `run.sh`, `mkrep.sh`, `grade.py`, `probes/`, `results/`), `src/guardrails/channel-limits.test.ts`, `src/guardrails/route-exports.test.ts`
